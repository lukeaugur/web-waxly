import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogPriceCache } from "@/db/schema";
import { fetchWithTimeout } from "@/lib/http";

interface TcgCsvGroup {
  groupId: number;
  name: string;
}

interface TcgCsvProduct {
  productId: number;
  name: string;
}

interface TcgCsvPrice {
  productId: number;
  marketPrice?: number | null;
  midPrice?: number | null;
  subTypeName?: string;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Looks up MTG card market value (in integer cents) from Scryfall's free API. */
export async function lookupScryfallMarketCents(
  name: string,
  finish: string,
  fetchFn: typeof fetch = fetch
): Promise<number | null> {
  try {
    const url = `https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(name)}`;
    const res = await fetchWithTimeout(url, {
      headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
      timeoutMs: 8000,
      fetchFn,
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
  } catch {
    return null;
  }
}

/**
 * Looks up Pokémon card market value (in integer cents) from TCGdex's free zero-key REST API.
 * Uses TCGplayer USD pricing first, falling back to Cardmarket EUR * 1.08 if needed.
 */
export async function lookupTcgdexMarketCents(
  name: string,
  options: { setName?: string; finish?: string; fetchFn?: typeof fetch } = {}
): Promise<number | null> {
  try {
    const fetchFn = options.fetchFn ?? fetch;
    const searchUrl = `https://api.tcgdex.net/v2/en/cards?name=${encodeURIComponent(name.trim())}`;
    const listRes = await fetchWithTimeout(searchUrl, {
      headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
      timeoutMs: 8000,
      fetchFn,
    });
    if (!listRes.ok) return null;
    const list = (await listRes.json()) as Array<{ id?: string; name?: string }>;
    if (!Array.isArray(list) || list.length === 0 || !list[0]?.id) return null;

    const detailUrl = `https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(list[0].id)}`;
    const detailRes = await fetchWithTimeout(detailUrl, {
      headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
      timeoutMs: 8000,
      fetchFn,
    });
    if (!detailRes.ok) return null;
    const detail = (await detailRes.json()) as {
      pricing?: {
        tcgplayer?: {
          normal?: { marketPrice?: number | null; midPrice?: number | null };
          holofoil?: { marketPrice?: number | null; midPrice?: number | null };
          reverseHolofoil?: { marketPrice?: number | null; midPrice?: number | null };
        };
        cardmarket?: { avg?: number | null; trend?: number | null };
      };
    };

    const tp = detail.pricing?.tcgplayer;
    const isFoil = options.finish === "foil";
    const usd = isFoil
      ? tp?.holofoil?.marketPrice ??
        tp?.holofoil?.midPrice ??
        tp?.reverseHolofoil?.marketPrice ??
        tp?.normal?.marketPrice
      : tp?.normal?.marketPrice ??
        tp?.normal?.midPrice ??
        tp?.holofoil?.marketPrice;

    if (typeof usd === "number" && Number.isFinite(usd) && usd > 0) {
      return Math.round(usd * 100);
    }

    const eur = detail.pricing?.cardmarket?.trend ?? detail.pricing?.cardmarket?.avg;
    if (typeof eur === "number" && Number.isFinite(eur) && eur > 0) {
      return Math.round(eur * 1.08 * 100);
    }
    return null;
  } catch {
    return null;
  }
}

interface MtgjsonPriceEntry {
  paper?: {
    tcgplayer?: { retail?: { normal?: Record<string, number>; foil?: Record<string, number> } };
    cardkingdom?: { retail?: { normal?: Record<string, number>; foil?: Record<string, number> } };
  };
}

/**
 * Extracts median retail USD cents across TCGplayer & Card Kingdom from an MTGJSON
 * `AllPricesToday` card entry (`normal` or `foil`).
 */
export function parseMtgjsonEntryCents(
  entry: MtgjsonPriceEntry | undefined,
  finish: string
): number | null {
  if (!entry?.paper) return null;
  const bucket = finish === "foil" ? "foil" : "normal";
  const prices: number[] = [];

  for (const vendor of [entry.paper.tcgplayer, entry.paper.cardkingdom]) {
    const map = vendor?.retail?.[bucket] ?? vendor?.retail?.normal;
    if (!map) continue;
    const vals = Object.values(map).filter((v) => typeof v === "number" && Number.isFinite(v) && v > 0);
    if (vals.length > 0) {
      prices.push(Math.round(vals[vals.length - 1] * 100));
    }
  }

  if (prices.length === 0) return null;
  return Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
}

/**
 * Looks up MTGJSON cached prices from `catalog_price_cache` (keyed `mtgjson::<name>::<finish>`)
 * so MTGJSON multi-vendor data triangulates cleanly with Scryfall & TCGCSV without blocking per-card calls.
 */
export function lookupMtgjsonCachedCents(
  db: WaxlyDb,
  name: string,
  finish: string
): number | null {
  const key = `mtgjson::${name.trim().toLowerCase()}::${finish === "foil" ? "foil" : "normal"}`;
  const row = db
    .select()
    .from(catalogPriceCache)
    .where(eq(catalogPriceCache.cacheKey, key))
    .get();
  if (!row || Date.now() - row.fetchedAt >= ONE_DAY_MS || row.marketValueCents <= 0) {
    return null;
  }
  return row.marketValueCents;
}

async function getTcgCsvGroupsCached(
  db: WaxlyDb,
  categoryId: number,
  fetchFn: typeof fetch
): Promise<TcgCsvGroup[]> {
  const cacheKey = `tcgcsv-groups::${categoryId}`;
  const now = Date.now();
  const cached = db
    .select()
    .from(catalogPriceCache)
    .where(eq(catalogPriceCache.cacheKey, cacheKey))
    .get();

  if (cached && now - cached.fetchedAt < ONE_DAY_MS) {
    try {
      return JSON.parse(cached.payloadJson) as TcgCsvGroup[];
    } catch {
      // Fall through and refresh
    }
  }

  try {
    const res = await fetchWithTimeout(`https://tcgcsv.com/tcgplayer/${categoryId}/groups`, {
      headers: { Accept: "application/json" },
      timeoutMs: 8000,
      fetchFn,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: TcgCsvGroup[] };
    const groups = (json.results ?? []).filter(
      (g): g is TcgCsvGroup => typeof g.groupId === "number" && typeof g.name === "string"
    );
    if (groups.length > 0) {
      db.insert(catalogPriceCache)
        .values({
          cacheKey,
          source: "tcgcsv",
          marketValueCents: 0,
          sampleCount: groups.length,
          confidence: "high",
          payloadJson: JSON.stringify(groups),
          fetchedAt: now,
        })
        .onConflictDoUpdate({
          target: catalogPriceCache.cacheKey,
          set: {
            payloadJson: JSON.stringify(groups),
            sampleCount: groups.length,
            fetchedAt: now,
          },
        })
        .run();
    }
    return groups;
  } catch {
    return [];
  }
}

/**
 * Looks up MTG or Pokémon card sold-market (`marketPrice`) and active-listed (`midPrice`)
 * values in integer cents from TCGCSV's free daily TCGplayer JSON mirror.
 */
export async function lookupTcgCsvBreakdown(
  db: WaxlyDb,
  params: { category: "mtg" | "pokemon"; name: string; setName?: string; finish?: string },
  fetchFn: typeof fetch = fetch
): Promise<{ marketCents: number | null; listedCents: number | null } | null> {
  if (!params.setName?.trim()) return null;
  const categoryId = params.category === "pokemon" ? 3 : 1;
  const groups = await getTcgCsvGroupsCached(db, categoryId, fetchFn);
  const lowerSet = params.setName.trim().toLowerCase();
  const matchedGroup = groups
    .filter((g) => g.name.trim().length >= 3 && lowerSet.includes(g.name.trim().toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (!matchedGroup) return null;

  try {
    const [prodRes, priceRes] = await Promise.all([
      fetchWithTimeout(`https://tcgcsv.com/tcgplayer/${categoryId}/${matchedGroup.groupId}/products`, {
        headers: { Accept: "application/json" },
        timeoutMs: 8000,
        fetchFn,
      }),
      fetchWithTimeout(`https://tcgcsv.com/tcgplayer/${categoryId}/${matchedGroup.groupId}/prices`, {
        headers: { Accept: "application/json" },
        timeoutMs: 8000,
        fetchFn,
      }),
    ]);
    if (!prodRes.ok || !priceRes.ok) return null;

    const prodJson = (await prodRes.json()) as { results?: TcgCsvProduct[] };
    const priceJson = (await priceRes.json()) as { results?: TcgCsvPrice[] };
    const wantedSubType = params.finish === "foil" ? "Foil" : "Normal";

    const pricesByProduct = new Map<number, TcgCsvPrice>();
    for (const p of priceJson.results ?? []) {
      const prev = pricesByProduct.get(p.productId);
      if (!prev || p.subTypeName === wantedSubType) {
        pricesByProduct.set(p.productId, p);
      }
    }

    const nameTokens = params.name
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    if (nameTokens.length === 0) return null;

    for (const prod of prodJson.results ?? []) {
      const prodLower = prod.name.toLowerCase();
      if (!nameTokens.every((t) => prodLower.includes(t))) continue;
      const priceRow = pricesByProduct.get(prod.productId);
      const marketUsd = priceRow?.marketPrice ?? 0;
      const listedUsd = priceRow?.midPrice ?? 0;
      const marketCents = marketUsd > 0 ? Math.round(marketUsd * 100) : null;
      const listedCents = listedUsd > 0 ? Math.round(listedUsd * 100) : null;
      if (marketCents !== null || listedCents !== null) {
        return { marketCents, listedCents };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Looks up MTG or Pokémon card market value (in integer cents) from TCGCSV's free daily
 * TCGplayer JSON mirror, using SQLite `catalog_price_cache` for group directories.
 */
export async function lookupTcgCsvMarketCents(
  db: WaxlyDb,
  params: { category: "mtg" | "pokemon"; name: string; setName?: string; finish?: string },
  fetchFn: typeof fetch = fetch
): Promise<number | null> {
  const breakdown = await lookupTcgCsvBreakdown(db, params, fetchFn);
  if (!breakdown) return null;
  return breakdown.marketCents ?? breakdown.listedCents;
}
