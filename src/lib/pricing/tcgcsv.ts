import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogPriceCache } from "@/db/schema";
import { fetchWithTimeout, readJsonSafe } from "@/lib/http";
import { safeJsonParse } from "@/lib/format";

interface TcgCsvGroup {
  groupId: number;
  name: string;
}

interface TcgCsvProduct {
  productId: number;
  name: string;
  extendedData?: Array<{ name?: string; value?: string }>;
}

interface TcgCsvPrice {
  productId: number;
  marketPrice?: number | null;
  midPrice?: number | null;
  subTypeName?: string;
}

interface TcgCsvSetCachePayload {
  products: TcgCsvProduct[];
  prices: TcgCsvPrice[];
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const SEALED_OR_NOISE_RE =
  /\b(booster|box|display|bundle|case|deck|tin|pack|sleeve|playmat|code card|lot of|mystery)\b/i;

function stripNameSuffixes(name: string): string {
  const cleaned = name.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || name.trim();
}

function normalizeNumber(raw?: string | null): string {
  if (!raw) return "";
  return raw.trim().toLowerCase().replace(/^0+/, "").split("/")[0]?.trim() ?? "";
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
    const parsed = safeJsonParse<TcgCsvGroup[] | null>(cached.payloadJson, null);
    if (parsed) return parsed;
  }

  try {
    const res = await fetchWithTimeout(`https://tcgcsv.com/tcgplayer/${categoryId}/groups`, {
      headers: { Accept: "application/json" },
      timeoutMs: 8000,
      fetchFn,
    });
    if (!res.ok) return [];
    const json = await readJsonSafe<{ results?: TcgCsvGroup[] }>(res);
    const groups = (Array.isArray(json?.results) ? json.results : []).filter(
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

async function getTcgCsvSetDataCached(
  db: WaxlyDb,
  categoryId: number,
  groupId: number,
  fetchFn: typeof fetch
): Promise<TcgCsvSetCachePayload | null> {
  const cacheKey = `tcgcsv-set::${categoryId}::${groupId}`;
  const now = Date.now();
  const cached = db
    .select()
    .from(catalogPriceCache)
    .where(eq(catalogPriceCache.cacheKey, cacheKey))
    .get();

  if (cached && now - cached.fetchedAt < ONE_DAY_MS) {
    const parsed = safeJsonParse<TcgCsvSetCachePayload | null>(cached.payloadJson, null);
    if (parsed) return parsed;
  }

  try {
    const [prodRes, priceRes] = await Promise.all([
      fetchWithTimeout(`https://tcgcsv.com/tcgplayer/${categoryId}/${groupId}/products`, {
        headers: { Accept: "application/json" },
        timeoutMs: 8000,
        fetchFn,
      }),
      fetchWithTimeout(`https://tcgcsv.com/tcgplayer/${categoryId}/${groupId}/prices`, {
        headers: { Accept: "application/json" },
        timeoutMs: 8000,
        fetchFn,
      }),
    ]);
    if (!prodRes.ok || !priceRes.ok) return null;

    const prodJson = (await prodRes.json()) as { results?: TcgCsvProduct[] };
    const priceJson = (await priceRes.json()) as { results?: TcgCsvPrice[] };
    const payload: TcgCsvSetCachePayload = {
      products: prodJson.results ?? [],
      prices: priceJson.results ?? [],
    };

    if (payload.products.length > 0 && payload.prices.length > 0) {
      db.insert(catalogPriceCache)
        .values({
          cacheKey,
          source: "tcgcsv",
          marketValueCents: 0,
          sampleCount: payload.products.length,
          confidence: "high",
          payloadJson: JSON.stringify(payload),
          fetchedAt: now,
        })
        .onConflictDoUpdate({
          target: catalogPriceCache.cacheKey,
          set: {
            payloadJson: JSON.stringify(payload),
            sampleCount: payload.products.length,
            fetchedAt: now,
          },
        })
        .run();
    }
    return payload;
  } catch {
    return null;
  }
}

function getTcgCsvProductNumber(prod: TcgCsvProduct): string {
  const numEntry = prod.extendedData?.find((d) => d.name?.toLowerCase() === "number");
  return normalizeNumber(numEntry?.value);
}

function scoreTcgCsvProduct(
  prod: TcgCsvProduct,
  targetNameLower: string,
  nameTokens: string[],
  targetNum: string
): number {
  const prodLower = prod.name.trim().toLowerCase();
  if (SEALED_OR_NOISE_RE.test(prodLower) && !SEALED_OR_NOISE_RE.test(targetNameLower)) {
    return -1;
  }
  if (!nameTokens.every((t) => prodLower.includes(t))) {
    return -1;
  }

  let score = 0;
  if (prodLower === targetNameLower) score += 60;
  else if (
    prodLower.startsWith(`${targetNameLower} -`) ||
    prodLower.startsWith(`${targetNameLower} (`)
  ) {
    score += 45;
  } else if (prodLower.startsWith(targetNameLower)) {
    score += 30;
  } else {
    score += 10;
  }

  const prodNum = getTcgCsvProductNumber(prod);
  if (targetNum && prodNum && prodNum === targetNum) {
    score += 50;
  } else if (targetNum && prodLower.includes(targetNum)) {
    score += 15;
  }
  return score;
}

/**
 * Looks up MTG or Pokémon card sold-market (`marketPrice`) and active-listed (`midPrice`)
 * values in integer cents from TCGCSV's free daily TCGplayer JSON mirror.
 * Caches per-set products & prices for 24h and scores matches by exact name, card #, and non-sealed.
 */
export async function lookupTcgCsvBreakdown(
  db: WaxlyDb,
  params: {
    category: "mtg" | "pokemon";
    name: string;
    setName?: string;
    cardNumber?: string;
    finish?: string;
  },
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

  const setData = await getTcgCsvSetDataCached(db, categoryId, matchedGroup.groupId, fetchFn);
  if (!setData) return null;

  const normalizedFinish = (params.finish ?? "nonfoil").toLowerCase();
  const subTypeRank = (subTypeName?: string): number => {
    const lower = (subTypeName ?? "").toLowerCase();
    if (normalizedFinish === "etched") {
      return lower.includes("etched") ? 3 : 0;
    }
    if (normalizedFinish === "foil") {
      if (params.category === "pokemon") {
        if (lower === "holofoil") return 3;
        if (lower.includes("holofoil") && !lower.includes("reverse")) return 2;
        if (lower.includes("foil")) return 1;
        return 0;
      }
      if (lower === "foil") return 3;
      if (lower.includes("foil")) return 2;
      return 0;
    }
    if (lower === "normal") return 3;
    if (lower === "unlimited") return 2;
    return 0;
  };

  const hasPositivePrice = (p: TcgCsvPrice): boolean =>
    (typeof p.marketPrice === "number" && p.marketPrice > 0) ||
    (typeof p.midPrice === "number" && p.midPrice > 0);

  const pricesByProduct = new Map<number, TcgCsvPrice>();
  for (const p of setData.prices) {
    const prev = pricesByProduct.get(p.productId);
    if (!prev) {
      pricesByProduct.set(p.productId, p);
      continue;
    }
    const nextPriced = hasPositivePrice(p);
    const prevPriced = hasPositivePrice(prev);
    if (
      (nextPriced && !prevPriced) ||
      (nextPriced === prevPriced && subTypeRank(p.subTypeName) > subTypeRank(prev.subTypeName))
    ) {
      pricesByProduct.set(p.productId, p);
    }
  }

  const targetNameLower = stripNameSuffixes(params.name).toLowerCase();
  const nameTokens = targetNameLower.split(/\s+/).filter((t) => t.length >= 2);
  if (nameTokens.length === 0) return null;
  const targetNum = normalizeNumber(params.cardNumber);

  const ranked = setData.products
    .map((prod) => ({
      prod,
      score: scoreTcgCsvProduct(prod, targetNameLower, nameTokens, targetNum),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score);

  for (const { prod } of ranked) {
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
}

/**
 * Looks up MTG or Pokémon card market value (in integer cents) from TCGCSV's free daily
 * TCGplayer JSON mirror, using SQLite `catalog_price_cache` for group & set directories.
 */
export async function lookupTcgCsvMarketCents(
  db: WaxlyDb,
  params: {
    category: "mtg" | "pokemon";
    name: string;
    setName?: string;
    cardNumber?: string;
    finish?: string;
  },
  fetchFn: typeof fetch = fetch
): Promise<number | null> {
  const breakdown = await lookupTcgCsvBreakdown(db, params, fetchFn);
  if (!breakdown) return null;
  return breakdown.marketCents ?? breakdown.listedCents;
}
