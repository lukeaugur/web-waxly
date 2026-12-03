import crypto from "node:crypto";
import { eq, max } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { lookupJustTcgPrice } from "./justtcg";
import { logger } from "./logger";
import { generateAndSyncUserNotifications } from "./notifications";
import { getEffectiveSetting, upsertSettings } from "./settings";
import { buildTheCardApiQuery, lookupTheCardApiPricing } from "./thecardapi";
import { parseCardAttributes, type CardCondition } from "./validation";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface DailySyncSummary {
  totalCards: number;
  checked: number;
  updated: number;
  skipped: number;
  failed: number;
  remainingStale: number;
  errors: string[];
  ranAt: number;
}

async function lookupScryfallNamedPriceCents(
  name: string,
  finish: string,
  fetchFn: typeof fetch
): Promise<number | null> {
  const url = `https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(name)}`;
  const res = await fetchFn(url, {
    headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    prices?: { usd?: string | null; usd_foil?: string | null; usd_etched?: string | null };
  };
  const raw =
    finish === "foil"
      ? data.prices?.usd_foil || data.prices?.usd
      : finish === "etched"
        ? data.prices?.usd_etched || data.prices?.usd_foil || data.prices?.usd
        : data.prices?.usd;
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : null;
}

async function fetchCardMarketPriceCents(params: {
  card: {
    category: string;
    name: string;
    setName: string;
    cardNumber: string;
    year: number | null;
    condition: CardCondition;
    attributes: string;
  };
  justTcgApiKey: string;
  theCardApiKey: string;
  customPricingApiUrl?: string;
  platform: "all" | "ebay" | "tcgplayer";
  fetchFn?: typeof fetch;
}): Promise<{
  priceCents: number | null;
  missingKey?: boolean;
  liquidityTier?: "liquid" | "moderate" | "illiquid";
}> {
  const {
    card,
    justTcgApiKey,
    theCardApiKey,
    customPricingApiUrl,
    platform,
    fetchFn = fetch,
  } = params;
  const attrs = parseCardAttributes(card.attributes);
  const finish = typeof attrs.finish === "string" ? attrs.finish : "nonfoil";

  if (card.category === "mtg" || card.category === "pokemon") {
    let priceCents: number | null = null;
    if (justTcgApiKey) {
      const justResult = await lookupJustTcgPrice({
        apiKey: justTcgApiKey,
        name: card.name,
        game: card.category,
        setName: card.setName,
        cardNumber: card.cardNumber,
        condition: card.condition,
        finish,
        fetchFn,
      });
      if (justResult) {
        priceCents = justResult.priceCents;
      }
    }
    if (priceCents === null && card.category === "mtg") {
      priceCents = await lookupScryfallNamedPriceCents(card.name, finish, fetchFn);
    }
    if (priceCents !== null || (!theCardApiKey && !customPricingApiUrl)) {
      return { priceCents };
    }
  }

  if (!theCardApiKey && !customPricingApiUrl) {
    return { priceCents: null, missingKey: true };
  }

  const query = buildTheCardApiQuery({
    name: card.name,
    year: card.year,
    setName: card.setName,
    cardNumber: card.cardNumber,
    parallel: typeof attrs.parallel === "string" ? attrs.parallel : null,
    gradeCompany: typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null,
    gradeValue: typeof attrs.gradeValue === "string" ? attrs.gradeValue : null,
  });
  const res = await lookupTheCardApiPricing({
    apiKey: theCardApiKey,
    query,
    platform,
    limit: 10,
    endpointUrl: customPricingApiUrl || undefined,
    fetchFn,
  });
  return {
    priceCents: res.summary.medianCents > 0 ? res.summary.medianCents : null,
    liquidityTier: res.liquidity?.tier,
  };
}

export async function syncSingleCardPrice(
  db: WaxlyDb,
  cardId: string,
  options: { fetchFn?: typeof fetch; nowMs?: number; userId?: string } = {}
): Promise<{ status: "updated" | "no_data" | "error"; marketValueCents: number | null }> {
  const card = db.select().from(cards).where(eq(cards.id, cardId)).get();
  if (!card) {
    throw new Error("Card not found");
  }

  const effectiveUserId = options.userId ?? card.userId;
  const now = options.nowMs ?? Date.now();
  const justTcgApiKey = getEffectiveSetting(db, "justtcg_api_key", effectiveUserId).value;
  const theCardApiKey = getEffectiveSetting(db, "thecardapi_api_key", effectiveUserId).value;
  const customPricingApiUrl = getEffectiveSetting(
    db,
    "custom_pricing_api_url",
    effectiveUserId
  ).value.trim();
  const platformRaw = getEffectiveSetting(db, "thecardapi_platform", effectiveUserId).value;
  const platform =
    platformRaw === "ebay" || platformRaw === "tcgplayer" ? platformRaw : "all";

  try {
    const { priceCents, missingKey, liquidityTier } = await fetchCardMarketPriceCents({
      card,
      justTcgApiKey,
      theCardApiKey,
      customPricingApiUrl,
      platform,
      fetchFn: options.fetchFn,
    });

    if (missingKey) {
      return { status: "no_data", marketValueCents: null };
    }

    if (priceCents !== null && priceCents > 0) {
      const nextAttrs = liquidityTier
        ? JSON.stringify({ ...parseCardAttributes(card.attributes), liquidityTier })
        : card.attributes;
      db.transaction((tx) => {
        tx.update(cards)
          .set({
            marketValueCents: priceCents,
            attributes: nextAttrs,
            lastPriceSyncAt: now,
            lastPriceSyncStatus: "updated",
            updatedAt: now,
          })
          .where(eq(cards.id, card.id))
          .run();

        tx.insert(priceSnapshots)
          .values({
            id: crypto.randomUUID(),
            cardId: card.id,
            marketValueCents: priceCents,
            source: "api",
            recordedAt: now,
          })
          .run();
      });
      return { status: "updated", marketValueCents: priceCents };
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
    fetchFn?: typeof fetch;
    userId?: string;
  }
): Promise<DailySyncSummary> {
  const now = Date.now();
  const staleAfterMs = options?.staleAfterMs ?? ONE_DAY_MS;
  const force = options?.force ?? false;
  const batchSize = options?.batchSize ?? 50;
  const fetchFn = options?.fetchFn ?? fetch;
  const userId = options?.userId;

  const theCardApiKey = getEffectiveSetting(db, "thecardapi_api_key", userId).value;
  const customPricingApiUrl = getEffectiveSetting(
    db,
    "custom_pricing_api_url",
    userId
  ).value.trim();
  const justTcgApiKey = getEffectiveSetting(db, "justtcg_api_key", userId).value;
  const platformSetting = getEffectiveSetting(db, "thecardapi_platform", userId).value;
  const platform =
    platformSetting === "ebay" || platformSetting === "tcgplayer" ? platformSetting : "all";

  const allCards = userId
    ? db.select().from(cards).where(eq(cards.userId, userId)).all()
    : db.select().from(cards).all();
  const latestApiRows = db
    .select({
      cardId: priceSnapshots.cardId,
      lastRecordedAt: max(priceSnapshots.recordedAt),
    })
    .from(priceSnapshots)
    .where(eq(priceSnapshots.source, "api"))
    .groupBy(priceSnapshots.cardId)
    .all();

  const lastPricedByCardId = new Map<string, number>();
  for (const row of latestApiRows) {
    if (typeof row.lastRecordedAt === "number") {
      lastPricedByCardId.set(row.cardId, row.lastRecordedAt);
    }
  }

  let checked = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const errors: string[] = [];

  // Partition fresh vs stale, then sort stale cards stalest-first (never-synced first, then highest value)
  const staleQueue: typeof allCards = [];
  for (const card of allCards) {
    if (card.priceLocked || card.status === "sold") {
      skipped++;
      continue;
    }
    const lastPriced = card.lastPriceSyncAt ?? lastPricedByCardId.get(card.id);
    if (!force && lastPriced && now - lastPriced < staleAfterMs) {
      skipped++;
    } else {
      staleQueue.push(card);
    }
  }

  staleQueue.sort((a, b) => {
    const aTs = a.lastPriceSyncAt ?? lastPricedByCardId.get(a.id) ?? 0;
    const bTs = b.lastPriceSyncAt ?? lastPricedByCardId.get(b.id) ?? 0;
    if (aTs !== bTs) return aTs - bTs;
    return b.marketValueCents - a.marketValueCents;
  });

  const targetCards = batchSize > 0 ? staleQueue.slice(0, batchSize) : staleQueue;
  const remainingStale = Math.max(0, staleQueue.length - targetCards.length);

  // Deduplicate identical card queries within one sync run and fetch with bounded concurrency (4)
  const priceCache = new Map<string, { priceCents: number | null; missingKey?: boolean; error?: string }>();
  const uniqueTasks = new Map<string, (typeof targetCards)[number]>();

  const cardWithKeys = targetCards.map((card) => {
    const attrs = parseCardAttributes(card.attributes);
    const finish = typeof attrs.finish === "string" ? attrs.finish : "nonfoil";
    const cacheKey = `${card.category}|${card.name.toLowerCase()}|${card.setName.toLowerCase()}|${card.cardNumber}|${card.condition}|${finish}`;
    if (!uniqueTasks.has(cacheKey)) {
      uniqueTasks.set(cacheKey, card);
    }
    return { card, cacheKey };
  });

  const uniqueEntries = Array.from(uniqueTasks.entries());
  const SYNC_CONCURRENCY = 4;
  for (let i = 0; i < uniqueEntries.length; i += SYNC_CONCURRENCY) {
    const chunk = uniqueEntries.slice(i, i + SYNC_CONCURRENCY);
    await Promise.all(
      chunk.map(async ([cacheKey, sampleCard]) => {
        try {
          const fetched = await fetchCardMarketPriceCents({
            card: sampleCard,
            justTcgApiKey,
            theCardApiKey,
            customPricingApiUrl,
            platform,
            fetchFn,
          });
          priceCache.set(cacheKey, {
            priceCents: fetched.priceCents,
            missingKey: fetched.missingKey,
          });
        } catch (err) {
          priceCache.set(cacheKey, {
            priceCents: null,
            error: err instanceof Error ? err.message : "Lookup failed",
          });
        }
      })
    );
  }

  for (const { card, cacheKey } of cardWithKeys) {
    const cached = priceCache.get(cacheKey);
    if (cached?.missingKey) {
      skipped++;
      continue;
    }

    checked++;
    if (cached?.error) {
      failed++;
      db.update(cards)
        .set({
          lastPriceSyncAt: now,
          lastPriceSyncStatus: "error",
        })
        .where(eq(cards.id, card.id))
        .run();
      const msg = `${card.name}: ${cached.error}`;
      errors.push(msg);
      logger.error("priceSync", msg);
      continue;
    }

    const newPriceCents = cached?.priceCents ?? null;
    if (newPriceCents !== null && newPriceCents > 0) {
      const resolvedCents = newPriceCents;
      db.transaction((tx) => {
        tx.update(cards)
          .set({
            marketValueCents: resolvedCents,
            lastPriceSyncAt: now,
            lastPriceSyncStatus: "updated",
            updatedAt: now,
          })
          .where(eq(cards.id, card.id))
          .run();

        tx.insert(priceSnapshots)
          .values({
            id: crypto.randomUUID(),
            cardId: card.id,
            marketValueCents: resolvedCents,
            source: "api",
            recordedAt: now,
          })
          .run();
      });
      updated++;
    } else {
      db.update(cards)
        .set({
          lastPriceSyncAt: now,
          lastPriceSyncStatus: "no_data",
        })
        .where(eq(cards.id, card.id))
        .run();
      skipped++;
    }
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
    failed,
    remainingStale,
    errors: errors.slice(0, 10),
    ranAt: now,
  };
}
