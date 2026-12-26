import { and, eq, inArray } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards } from "@/db/schema";
import { logger } from "./logger";
import { generateAndSyncUserNotifications } from "./notifications";
import { resolveCardValuation } from "./pricing/engine";
import type { NormalizedValuation } from "./pricing/normalize";
import { compactHistoricalSnapshots, recordCardValuation } from "./pricing/rollup";
import { getEffectiveSetting, getPricingMinConfidence, upsertSettings } from "./settings";
import { parseCardAttributes } from "./validation";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
export const INTERNAL_SYNC_CHUNK_SIZE = 100;
const MAX_REPORTED_SKIPPED = 100;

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

function getPricingKeys(db: WaxlyDb, userId?: string) {
  const recordSnapshot =
    getEffectiveSetting(db, "auto_price_snapshot", userId).value !== "false";
  const minConfidence = getPricingMinConfidence(db, userId);
  return { recordSnapshot, minConfidence };
}

export async function syncSingleCardPrice(
  db: WaxlyDb,
  cardId: string,
  options: { fetchFn?: typeof fetch; nowMs?: number; userId?: string; force?: boolean } = {}
): Promise<{
  status: "updated" | "preserved" | "no_data" | "error";
  marketValueCents: number | null;
}> {
  const card = db.select().from(cards).where(eq(cards.id, cardId)).get();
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
      if (result.preserved) {
        return { status: "preserved", marketValueCents: card.marketValueCents };
      }
      return { status: "updated", marketValueCents: valuation.marketValueCents };
    }

    db.update(cards)
      .set({ lastPriceSyncAt: now, lastPriceSyncStatus: "no_data" })
      .where(eq(cards.id, card.id))
      .run();
    return { status: "no_data", marketValueCents: null };
  } catch (error) {
    logger.error("priceSync", `Single card sync failed for "${card.name}"`, error);
    db.update(cards)
      .set({ lastPriceSyncAt: now, lastPriceSyncStatus: "error" })
      .where(eq(cards.id, card.id))
      .run();
    return { status: "error", marketValueCents: null };
  }
}

export async function runDailyPriceSync(
  db: WaxlyDb,
  options?: {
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
): Promise<DailySyncSummary> {
  const now = Date.now();
  const staleAfterMs = options?.staleAfterMs ?? ONE_DAY_MS;
  const force = options?.force ?? false;
  const batchSize = options?.batchSize ?? 250;
  const chunkSize = Math.max(1, options?.chunkSize ?? INTERNAL_SYNC_CHUNK_SIZE);
  const cardIds = options?.cardIds?.filter((id) => id.trim().length > 0);
  const fetchFn = options?.fetchFn ?? fetch;
  const userId = options?.userId;
  const keys = getPricingKeys(db, userId);

  const conditions = [];
  if (userId) conditions.push(eq(cards.userId, userId));
  if (cardIds && cardIds.length > 0) conditions.push(inArray(cards.id, cardIds));

  const allCards =
    conditions.length === 0
      ? db.select().from(cards).all()
      : conditions.length === 1
        ? db.select().from(cards).where(conditions[0]).all()
        : db
            .select()
            .from(cards)
            .where(and(...conditions))
            .all();

  let checked = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const skipReasons: SyncSkipReasons = {
    locked: 0,
    fresh: 0,
    noData: 0,
    lowConfidencePreserved: 0,
  };
  const skippedCards: SyncSkippedCardItem[] = [];
  const errors: string[] = [];

  function pushSkippedCard(cardId: string, name: string, reason: string) {
    if (skippedCards.length < MAX_REPORTED_SKIPPED) {
      skippedCards.push({ cardId, name, reason });
    }
  }

  const staleQueue: typeof allCards = [];
  for (const card of allCards) {
    if (card.priceLocked || card.status === "sold") {
      skipped++;
      if (card.priceLocked) {
        skipReasons.locked++;
        pushSkippedCard(card.id, card.name, "Price locked");
      }
      continue;
    }
    const lastPriced = card.lastPriceSyncAt;
    if (!force && lastPriced && now - lastPriced < staleAfterMs) {
      skipped++;
      skipReasons.fresh++;
      pushSkippedCard(card.id, card.name, "Recently synced (fresh)");
    } else {
      staleQueue.push(card);
    }
  }

  staleQueue.sort((a, b) => {
    const aTs = a.lastPriceSyncAt ?? 0;
    const bTs = b.lastPriceSyncAt ?? 0;
    if (aTs !== bTs) return aTs - bTs;
    return b.marketValueCents - a.marketValueCents;
  });

  const targetCards = batchSize > 0 ? staleQueue.slice(0, batchSize) : staleQueue;
  const remainingStale = Math.max(0, staleQueue.length - targetCards.length);
  const totalTarget = targetCards.length;

  options?.onProgress?.(0, totalTarget);
  let resolvedCardCount = 0;

  const SYNC_CONCURRENCY = 4;
  let cancelled = false;
  for (let offset = 0; offset < targetCards.length; offset += chunkSize) {
    if (options?.shouldCancel?.()) {
      cancelled = true;
      break;
    }
    const chunkCards = targetCards.slice(offset, offset + chunkSize);
    const priceCache = new Map<string, { valuation: NormalizedValuation | null; error?: string }>();
    const uniqueTasks = new Map<string, (typeof targetCards)[number]>();
    const keyCardCounts = new Map<string, number>();

    const cardWithKeys = chunkCards.map((card) => {
      const attrs = parseCardAttributes(card.attributes);
      const finish = typeof attrs.finish === "string" ? attrs.finish : "nonfoil";
      const cacheKey = `${card.category}|${card.name.toLowerCase()}|${card.setName.toLowerCase()}|${card.cardNumber}|${card.condition}|${finish}`;
      if (!uniqueTasks.has(cacheKey)) {
        uniqueTasks.set(cacheKey, card);
      }
      keyCardCounts.set(cacheKey, (keyCardCounts.get(cacheKey) ?? 0) + 1);
      return { card, cacheKey };
    });

    const uniqueEntries = Array.from(uniqueTasks.entries());
    for (let i = 0; i < uniqueEntries.length; i += SYNC_CONCURRENCY) {
      if (options?.shouldCancel?.()) {
        cancelled = true;
        break;
      }
      const concurrentSlice = uniqueEntries.slice(i, i + SYNC_CONCURRENCY);
      await Promise.all(
        concurrentSlice.map(async ([cacheKey, sampleCard]) => {
          try {
            const valuation = await resolveCardValuation(db, sampleCard, {
              ...keys,
              force,
              fetchFn,
            });
            priceCache.set(cacheKey, { valuation });
          } catch (err) {
            priceCache.set(cacheKey, {
              valuation: null,
              error: err instanceof Error ? err.message : "Lookup failed",
            });
          } finally {
            resolvedCardCount += keyCardCounts.get(cacheKey) ?? 1;
            options?.onProgress?.(resolvedCardCount, totalTarget);
          }
        })
      );
    }

    for (const { card, cacheKey } of cardWithKeys) {
      const cached = priceCache.get(cacheKey);
      checked++;

      if (cached?.error) {
        failed++;
        db.update(cards)
          .set({ lastPriceSyncAt: now, lastPriceSyncStatus: "error" })
          .where(eq(cards.id, card.id))
          .run();
        const msg = `${card.name}: ${cached.error}`;
        errors.push(msg);
        pushSkippedCard(card.id, card.name, `Error: ${cached.error}`);
        logger.error("priceSync", msg);
        continue;
      }

      const valuation = cached?.valuation ?? null;
      if (valuation && (valuation.marketValueCents > 0 || (valuation.listedPriceCents ?? 0) > 0)) {
        const result = recordCardValuation(db, card.id, valuation, {
          nowMs: now,
          recordSnapshot: keys.recordSnapshot,
          minConfidence: keys.minConfidence,
        });
        if (result.preserved) {
          skipped++;
          skipReasons.lowConfidencePreserved++;
          pushSkippedCard(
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
          .where(eq(cards.id, card.id))
          .run();
        skipped++;
        skipReasons.noData++;
        pushSkippedCard(card.id, card.name, "No new sales data");
      }
    }
  }

  // Run tiered snapshot compaction (0-90d daily -> 90d-2y weekly -> 2y+ monthly)
  try {
    compactHistoricalSnapshots(db, now);
  } catch (err) {
    logger.warn("priceSync", "Snapshot compaction skipped", err);
  }

  const summaryText = `${updated} updated, ${skipped} skipped${failed > 0 ? `, ${failed} failed` : ""}${remainingStale > 0 ? ` (${remainingStale} queued)` : ""}`;
  upsertSettings(
    db,
    {
      last_price_sync_at: new Date(now).toISOString(),
      last_price_sync_summary: summaryText,
    },
    userId
  );

  if (userId) {
    try {
      generateAndSyncUserNotifications(db, userId, now);
    } catch (err) {
      logger.warn("priceSync", "Failed to refresh notifications after sync", err);
    }
  }

  return {
    totalCards: allCards.length,
    checked,
    updated,
    skipped,
    skipReasons,
    ...(skippedCards.length > 0 ? { skippedCards } : {}),
    failed,
    remainingStale,
    errors: errors.slice(0, 10),
    ...(cancelled ? { cancelled: true } : {}),
    ranAt: now,
  };
}
