import { and, eq, inArray, ne, type SQL } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, type CardRow } from "@/db/schema";
import { logger } from "./logger";
import { generateAndSyncUserNotifications } from "./notifications";
import { resolveCardValuation } from "./pricing/engine";
import type { NormalizedValuation } from "./pricing/normalize";
import { compactHistoricalSnapshots, recordCardValuation } from "./pricing/rollup";
import { getEffectiveSetting, getPricingMinConfidence, upsertSettings } from "./settings";
import { parseCardAttributes } from "./validation";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
export const INTERNAL_SYNC_CHUNK_SIZE = 100;
const SYNC_CONCURRENCY = 4;
const MAX_REPORTED_SKIPPED = 100;
const MAX_ERROR_MESSAGE_LENGTH = 160;

export interface SyncSkippedCardItem {
  cardId: string;
  name: string;
  reason: string;
}

export interface SyncSkipReasons {
  locked: number;
  fresh: number;
  noData: number;
  lowConfidencePreserved: number;
}

export interface DailySyncSummary {
  totalCards: number;
  checked: number;
  updated: number;
  skipped: number;
  skipReasons: SyncSkipReasons;
  skippedCards?: SyncSkippedCardItem[];
  failed: number;
  remainingStale: number;
  errors: string[];
  cancelled?: boolean;
  ranAt: number;
}

export interface RunDailySyncOptions {
  force?: boolean;
  staleAfterMs?: number;
  batchSize?: number;
  chunkSize?: number;
  cardIds?: string[];
  onProgress?: (checked: number, total: number) => void;
  shouldCancel?: () => boolean;
  fetchFn?: typeof fetch;
  userId?: string;
}

interface PricingKeys {
  recordSnapshot: boolean;
  minConfidence: ReturnType<typeof getPricingMinConfidence>;
}

interface CachedLookupResult {
  valuation: NormalizedValuation | null;
  error?: string;
}

function getPricingKeys(db: WaxlyDb, userId?: string): PricingKeys {
  const recordSnapshot =
    getEffectiveSetting(db, "auto_price_snapshot", userId).value !== "false";
  const minConfidence = getPricingMinConfidence(db, userId);
  return { recordSnapshot, minConfidence };
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Lookup failed";
  const singleLine = raw.replace(/\s+/g, " ").trim();
  return singleLine.length > MAX_ERROR_MESSAGE_LENGTH
    ? `${singleLine.slice(0, MAX_ERROR_MESSAGE_LENGTH)}…`
    : singleLine || "Lookup failed";
}

function cardScope(cardId: string, userId?: string): SQL {
  if (userId) {
    return and(eq(cards.id, cardId), eq(cards.userId, userId)) as SQL;
  }
  return eq(cards.id, cardId);
}

/** Variant-safe dedupe key matching `pricing/engine.ts` cache semantics. */
export function buildSyncDedupeKey(card: CardRow): string {
  const attrs = parseCardAttributes(card.attributes);
  const str = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
  return [
    card.category.trim().toLowerCase(),
    card.name.trim().toLowerCase(),
    card.setName.trim().toLowerCase(),
    card.cardNumber.trim().toLowerCase(),
    card.year ?? "",
    card.condition,
    str(attrs.finish) || "nonfoil",
    str(attrs.parallel),
    str(attrs.variation),
    str(attrs.subset),
    str(attrs.serialNumber),
    str(attrs.language),
    str(card.gradeCompany ?? attrs.gradeCompany),
    str(card.gradeValue ?? attrs.gradeValue),
  ].join("|");
}

function loadEligibleCards(
  db: WaxlyDb,
  options: { userId?: string; cardIds?: string[] }
): CardRow[] {
  const conditions: SQL[] = [ne(cards.status, "sold")];
  if (options.userId) conditions.push(eq(cards.userId, options.userId));
  if (options.cardIds && options.cardIds.length > 0) {
    conditions.push(inArray(cards.id, options.cardIds));
  }
  return db
    .select()
    .from(cards)
    .where(and(...conditions))
    .all();
}

function partitionCardsForSync(
  allCards: CardRow[],
  options: { now: number; force: boolean; staleAfterMs: number; batchSize: number }
) {
  const skippedCards: SyncSkippedCardItem[] = [];
  const skipReasons: SyncSkipReasons = {
    locked: 0,
    fresh: 0,
    noData: 0,
    lowConfidencePreserved: 0,
  };
  let skipped = 0;
  const staleQueue: CardRow[] = [];

  const pushSkipped = (cardId: string, name: string, reason: string) => {
    if (skippedCards.length < MAX_REPORTED_SKIPPED) {
      skippedCards.push({ cardId, name, reason });
    }
  };

  for (const card of allCards) {
    if (card.priceLocked) {
      skipped++;
      skipReasons.locked++;
      pushSkipped(card.id, card.name, "Price locked");
      continue;
    }
    if (
      !options.force &&
      card.lastPriceSyncAt &&
      options.now - card.lastPriceSyncAt < options.staleAfterMs
    ) {
      skipped++;
      skipReasons.fresh++;
      pushSkipped(card.id, card.name, "Recently synced (fresh)");
      continue;
    }
    staleQueue.push(card);
  }

  staleQueue.sort((a, b) => {
    const aTs = a.lastPriceSyncAt ?? 0;
    const bTs = b.lastPriceSyncAt ?? 0;
    return aTs !== bTs ? aTs - bTs : b.marketValueCents - a.marketValueCents;
  });

  const targetCards = options.batchSize > 0 ? staleQueue.slice(0, options.batchSize) : staleQueue;
  const remainingStale = Math.max(0, staleQueue.length - targetCards.length);
  return { targetCards, remainingStale, skipped, skipReasons, skippedCards, pushSkipped };
}

async function resolveUniqueValuations(
  db: WaxlyDb,
  entries: Array<[string, CardRow]>,
  priceCache: Map<string, CachedLookupResult>,
  ctx: {
    keys: PricingKeys;
    force: boolean;
    fetchFn: typeof fetch;
    shouldCancel?: () => boolean;
    onResolvedKey: (cacheKey: string) => void;
  }
): Promise<boolean> {
  for (let i = 0; i < entries.length; i += SYNC_CONCURRENCY) {
    if (ctx.shouldCancel?.()) return true;
    const slice = entries.slice(i, i + SYNC_CONCURRENCY);
    await Promise.all(
      slice.map(async ([cacheKey, sampleCard]) => {
        try {
          const valuation = await resolveCardValuation(db, sampleCard, {
            ...ctx.keys,
            force: ctx.force,
            fetchFn: ctx.fetchFn,
          });
          priceCache.set(cacheKey, { valuation });
        } catch (err) {
          priceCache.set(cacheKey, { valuation: null, error: sanitizeErrorMessage(err) });
        } finally {
          ctx.onResolvedKey(cacheKey);
        }
      })
    );
  }
  return false;
}

export async function syncSingleCardPrice(
  db: WaxlyDb,
  cardId: string,
  options: { fetchFn?: typeof fetch; nowMs?: number; userId?: string; force?: boolean } = {}
): Promise<{
  status: "updated" | "preserved" | "no_data" | "error";
  marketValueCents: number | null;
}> {
  const scope = cardScope(cardId, options.userId);
  const card = db.select().from(cards).where(scope).get();
  if (!card) {
    throw new Error("Card not found");
  }
  if (card.priceLocked || card.status === "sold") {
    return { status: "no_data", marketValueCents: card.marketValueCents };
  }

  const effectiveUserId = options.userId ?? card.userId;
  const now = options.nowMs ?? Date.now();
  const keys = getPricingKeys(db, effectiveUserId);

  try {
    const valuation = await resolveCardValuation(db, card, {
      ...keys,
      force: options.force ?? true,
      fetchFn: options.fetchFn,
    });

    if (valuation && (valuation.marketValueCents > 0 || (valuation.listedPriceCents ?? 0) > 0)) {
      const result = recordCardValuation(db, card.id, valuation, {
        nowMs: now,
        recordSnapshot: keys.recordSnapshot,
        minConfidence: keys.minConfidence,
      });
      return result.preserved
        ? { status: "preserved", marketValueCents: card.marketValueCents }
        : { status: "updated", marketValueCents: valuation.marketValueCents };
    }

    db.update(cards)
      .set({ lastPriceSyncAt: now, lastPriceSyncStatus: "no_data" })
      .where(scope)
      .run();
    return { status: "no_data", marketValueCents: null };
  } catch (error) {
    const message = sanitizeErrorMessage(error);
    logger.error("priceSync", `Single card sync failed for "${card.name}": ${message}`);
    db.update(cards)
      .set({ lastPriceSyncAt: now, lastPriceSyncStatus: "error" })
      .where(scope)
      .run();
    return { status: "error", marketValueCents: null };
  }
}

export async function runDailyPriceSync(
  db: WaxlyDb,
  options?: RunDailySyncOptions
): Promise<DailySyncSummary> {
  const now = Date.now();
  const staleAfterMs = options?.staleAfterMs ?? ONE_DAY_MS;
  const force = options?.force ?? false;
  const batchSize = options?.batchSize ?? 250;
  const chunkSize = Math.max(1, options?.chunkSize ?? INTERNAL_SYNC_CHUNK_SIZE);
  const cardIds = options?.cardIds?.map((id) => id.trim()).filter(Boolean);
  const fetchFn = options?.fetchFn ?? fetch;
  const userId = options?.userId;
  const keys = getPricingKeys(db, userId);

  const allCards = loadEligibleCards(db, { userId, cardIds });
  const plan = partitionCardsForSync(allCards, { now, force, staleAfterMs, batchSize });

  let { skipped } = plan;
  let checked = 0;
  let updated = 0;
  let failed = 0;
  let resolvedCardCount = 0;
  let cancelled = false;
  const errors: string[] = [];

  // Shared across chunks so identical variants split across boundaries are looked up once.
  const priceCache = new Map<string, CachedLookupResult>();
  options?.onProgress?.(0, plan.targetCards.length);

  for (let offset = 0; offset < plan.targetCards.length; offset += chunkSize) {
    if (options?.shouldCancel?.()) {
      cancelled = true;
      break;
    }

    const chunk = plan.targetCards.slice(offset, offset + chunkSize);
    const uniquePending = new Map<string, CardRow>();
    const keyCounts = new Map<string, number>();

    const keyedChunk = chunk.map((card) => {
      const cacheKey = buildSyncDedupeKey(card);
      if (!priceCache.has(cacheKey) && !uniquePending.has(cacheKey)) {
        uniquePending.set(cacheKey, card);
      }
      keyCounts.set(cacheKey, (keyCounts.get(cacheKey) ?? 0) + 1);
      return { card, cacheKey };
    });

    cancelled = await resolveUniqueValuations(db, Array.from(uniquePending.entries()), priceCache, {
      keys,
      force,
      fetchFn,
      shouldCancel: options?.shouldCancel,
      onResolvedKey: (key) => {
        resolvedCardCount += keyCounts.get(key) ?? 1;
        options?.onProgress?.(resolvedCardCount, plan.targetCards.length);
      },
    });

    for (const { card, cacheKey } of keyedChunk) {
      const cached = priceCache.get(cacheKey);
      if (!cached) continue;

      checked++;
      const scope = cardScope(card.id, userId);

      if (cached.error) {
        failed++;
        db.update(cards)
          .set({ lastPriceSyncAt: now, lastPriceSyncStatus: "error" })
          .where(scope)
          .run();
        const msg = `${card.name}: ${cached.error}`;
        errors.push(msg);
        plan.pushSkipped(card.id, card.name, `Error: ${cached.error}`);
        logger.error("priceSync", msg);
        continue;
      }

      const valuation = cached.valuation;
      if (valuation && (valuation.marketValueCents > 0 || (valuation.listedPriceCents ?? 0) > 0)) {
        const result = recordCardValuation(db, card.id, valuation, {
          nowMs: now,
          recordSnapshot: keys.recordSnapshot,
          minConfidence: keys.minConfidence,
        });
        if (result.preserved) {
          skipped++;
          plan.skipReasons.lowConfidencePreserved++;
          plan.pushSkipped(
            card.id,
            card.name,
            `Below ${keys.minConfidence} confidence (kept baseline)`
          );
        } else {
          updated++;
        }
      } else {
        db.update(cards)
          .set({ lastPriceSyncAt: now, lastPriceSyncStatus: "no_data" })
          .where(scope)
          .run();
        skipped++;
        plan.skipReasons.noData++;
        plan.pushSkipped(card.id, card.name, "No new sales data");
      }
    }

    if (cancelled) break;
  }

  if (!cancelled) {
    try {
      compactHistoricalSnapshots(db, now);
    } catch (err) {
      logger.warn("priceSync", "Snapshot compaction skipped", err);
    }
    if (userId) {
      try {
        generateAndSyncUserNotifications(db, userId, now);
      } catch (err) {
        logger.warn("priceSync", "Failed to refresh notifications after sync", err);
      }
    }
  }

  const summaryText = `${cancelled ? "Cancelled: " : ""}${updated} updated, ${skipped} skipped${failed > 0 ? `, ${failed} failed` : ""}${plan.remainingStale > 0 ? ` (${plan.remainingStale} queued)` : ""}`;
  upsertSettings(
    db,
    {
      last_price_sync_at: new Date(now).toISOString(),
      last_price_sync_summary: summaryText,
    },
    userId
  );

  return {
    totalCards: allCards.length,
    checked,
    updated,
    skipped,
    skipReasons: plan.skipReasons,
    ...(plan.skippedCards.length > 0 ? { skippedCards: plan.skippedCards } : {}),
    failed,
    remainingStale: plan.remainingStale,
    errors,
    ...(cancelled ? { cancelled: true } : {}),
    ranAt: now,
  };
}
