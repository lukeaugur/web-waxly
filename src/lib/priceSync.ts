import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { lookupJustTcgPrice } from "./justtcg";
import { logger } from "./logger";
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
  platform: "all" | "ebay" | "tcgplayer";
  fetchFn?: typeof fetch;
}): Promise<{
  priceCents: number | null;
  missingKey?: boolean;
  liquidityTier?: "liquid" | "moderate" | "illiquid";
}> {
  const { card, justTcgApiKey, theCardApiKey, platform, fetchFn = fetch } = params;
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
    if (priceCents !== null || !theCardApiKey) {
      return { priceCents };
    }
  }

  if (!theCardApiKey) {
    return { priceCents: null, missingKey: true };
  }

  const query = buildTheCardApiQuery({
    name: card.name,
    year: card.year,
    setName: card.setName,
    cardNumber: card.cardNumber,
  });
  const res = await lookupTheCardApiPricing({
    apiKey: theCardApiKey,
    query,
    platform,
    limit: 10,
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
  options: { fetchFn?: typeof fetch; nowMs?: number } = {}
): Promise<{ status: "updated" | "no_data" | "error"; marketValueCents: number | null }> {
  const card = db.select().from(cards).where(eq(cards.id, cardId)).get();
  if (!card) {
    throw new Error("Card not found");
  }

  const now = options.nowMs ?? Date.now();
  const justTcgApiKey = getEffectiveSetting(db, "justtcg_api_key").value;
  const theCardApiKey = getEffectiveSetting(db, "thecardapi_api_key").value;
  const platformRaw = getEffectiveSetting(db, "thecardapi_platform").value;
  const platform =
    platformRaw === "ebay" || platformRaw === "tcgplayer" ? platformRaw : "all";

  try {
    const { priceCents, missingKey, liquidityTier } = await fetchCardMarketPriceCents({
      card,
      justTcgApiKey,
      theCardApiKey,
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
    fetchFn?: typeof fetch;
  }
): Promise<DailySyncSummary> {
  const now = Date.now();
  const staleAfterMs = options?.staleAfterMs ?? ONE_DAY_MS;
  const force = options?.force ?? false;
  const fetchFn = options?.fetchFn ?? fetch;

  const theCardApiKey = getEffectiveSetting(db, "thecardapi_api_key").value;
  const justTcgApiKey = getEffectiveSetting(db, "justtcg_api_key").value;
  const platformSetting = getEffectiveSetting(db, "thecardapi_platform").value;
  const platform =
    platformSetting === "ebay" || platformSetting === "tcgplayer" ? platformSetting : "all";

  const allCards = db.select().from(cards).all();
  const latestApiSnapshots = db
    .select()
    .from(priceSnapshots)
    .where(eq(priceSnapshots.source, "api"))
    .orderBy(desc(priceSnapshots.recordedAt))
    .all();

  const lastPricedByCardId = new Map<string, number>();
  for (const snap of latestApiSnapshots) {
    if (!lastPricedByCardId.has(snap.cardId)) {
      lastPricedByCardId.set(snap.cardId, snap.recordedAt);
    }
  }

  let checked = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const errors: string[] = [];

  // Cache identical card queries within one sync run to save API quota
  const priceCache = new Map<string, number | null>();

  for (const card of allCards) {
    const lastPriced = card.lastPriceSyncAt ?? lastPricedByCardId.get(card.id);
    if (!force && lastPriced && now - lastPriced < staleAfterMs) {
      skipped++;
      continue;
    }

    const attrs = parseCardAttributes(card.attributes);
    const finish = typeof attrs.finish === "string" ? attrs.finish : "nonfoil";
    const cacheKey = `${card.category}|${card.name.toLowerCase()}|${card.setName.toLowerCase()}|${card.cardNumber}|${card.condition}|${finish}`;

    checked++;
    let newPriceCents: number | null = null;

    try {
      if (priceCache.has(cacheKey)) {
        newPriceCents = priceCache.get(cacheKey) ?? null;
      } else {
        const fetched = await fetchCardMarketPriceCents({
          card,
          justTcgApiKey,
          theCardApiKey,
          platform,
          fetchFn,
        });
        if (fetched.missingKey) {
          priceCache.set(cacheKey, null);
          skipped++;
          checked--;
          continue;
        }
        newPriceCents = fetched.priceCents;
        priceCache.set(cacheKey, newPriceCents);
      }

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
    } catch (err) {
      failed++;
      db.update(cards)
        .set({
          lastPriceSyncAt: now,
          lastPriceSyncStatus: "error",
        })
        .where(eq(cards.id, card.id))
        .run();
      const msg = `${card.name}: ${err instanceof Error ? err.message : "Lookup failed"}`;
      errors.push(msg);
      logger.error("priceSync", msg);
    }
  }

  const summaryText = `${updated} updated, ${skipped} skipped${failed > 0 ? `, ${failed} failed` : ""}`;
  upsertSettings(db, {
    last_price_sync_at: new Date(now).toISOString(),
    last_price_sync_summary: summaryText,
  });

  return {
    totalCards: allCards.length,
    checked,
    updated,
    skipped,
    failed,
    errors: errors.slice(0, 10),
    ranAt: now,
  };
}
