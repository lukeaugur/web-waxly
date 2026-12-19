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
  extendedData?: Array<{ name?: string; value?: string }>;
}

interface TcgCsvPrice {
  productId: number;
  marketPrice?: number | null;
  midPrice?: number | null;
  subTypeName?: string;
}

interface ScryfallCardPayload {
  name?: string;
  set_name?: string;
  collector_number?: string;
  prices?: { usd?: string | null; usd_foil?: string | null; usd_etched?: string | null };
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const SEALED_OR_NOISE_RE =
  /\b(booster|box|display|bundle|case|deck|tin|pack|sleeve|playmat|code card|lot of|mystery)\b/i;

/** Strips parenthetical variant/finish tags (e.g. `(Foil)`, `(Alt Art)`, `(SIR)`) for API lookups. */
export function stripCardNameSuffixes(name: string): string {
  const cleaned = name.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || name.trim();
}

function normalizeCardNumber(raw?: string | null): string {
  if (!raw) return "";
  return raw.trim().toLowerCase().replace(/^0+/, "").split("/")[0]?.trim() ?? "";
}

function extractScryfallPriceCents(data: ScryfallCardPayload, finish: string): number | null {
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

/**
 * Looks up MTG card market value (in integer cents) from Scryfall's free API.
 * Prefers exact print matching via `setName` / `cardNumber` before falling back to fuzzy name.
 */
export async function lookupScryfallMarketCents(
  name: string,
  finish: string,
  fetchFnOrOptions:
    | typeof fetch
    | {
        setName?: string;
        setCode?: string;
        cardNumber?: string;
        externalId?: string;
        fetchFn?: typeof fetch;
      } = fetch
): Promise<number | null> {
  const fetchFn =
    typeof fetchFnOrOptions === "function" ? fetchFnOrOptions : (fetchFnOrOptions.fetchFn ?? fetch);
  const setName = typeof fetchFnOrOptions === "function" ? "" : (fetchFnOrOptions.setName ?? "").trim();
  const setCode = typeof fetchFnOrOptions === "function" ? "" : (fetchFnOrOptions.setCode ?? "").trim().toLowerCase();
  const externalId = typeof fetchFnOrOptions === "function" ? "" : (fetchFnOrOptions.externalId ?? "").trim();
  const cardNumber =
    typeof fetchFnOrOptions === "function" ? "" : normalizeCardNumber(fetchFnOrOptions.cardNumber);
  const cleanName = stripCardNameSuffixes(name);
  const headers = { Accept: "application/json", "User-Agent": "Waxly/1.0" };

  try {
    // 0. Direct UUID lookup when canonical Scryfall ID is stored
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(externalId)) {
      const directRes = await fetchWithTimeout(
        `https://api.scryfall.com/cards/${encodeURIComponent(externalId)}`,
        { headers, timeoutMs: 8000, fetchFn }
      );
      if (directRes.ok) {
        const directData = (await directRes.json()) as ScryfallCardPayload;
        const cents = extractScryfallPriceCents(directData, finish);
        if (cents !== null) return cents;
      }
    }

    // 1. Try print-specific search when setCode, cardNumber, or setName is known
    if (setCode || cardNumber || setName) {
      const escapedName = cleanName.replace(/"/g, "");
      const clauses = [`!"${escapedName}"`];
      if (setCode) clauses.push(`set:${setCode}`);
      if (cardNumber) clauses.push(`cn:${cardNumber}`);
      const searchUrl = `https://api.scryfall.com/cards/search?unique=prints&q=${encodeURIComponent(
        clauses.join(" ")
      )}`;
      const searchRes = await fetchWithTimeout(searchUrl, {
        headers,
        timeoutMs: 8000,
        fetchFn,
      });
      if (searchRes.ok) {
        const payload = (await searchRes.json()) as { data?: ScryfallCardPayload[] };
        const candidates = payload.data ?? [];
        if (candidates.length > 0) {
          const lowerSet = setName.toLowerCase();
          const best =
            (lowerSet
              ? candidates.find((c) => {
                  const candidateSet = (c.set_name ?? "").toLowerCase();
                  const numMatch =
                    !cardNumber || normalizeCardNumber(c.collector_number) === cardNumber;
                  return numMatch && (candidateSet === lowerSet || candidateSet.includes(lowerSet) || lowerSet.includes(candidateSet));
                })
              : undefined) ??
            (cardNumber
              ? candidates.find((c) => normalizeCardNumber(c.collector_number) === cardNumber)
              : undefined) ??
            candidates[0];
          const cents = extractScryfallPriceCents(best, finish);
          if (cents !== null) return cents;
        }
      }
    }

    // 2. Fallback to fuzzy named lookup
    const url = `https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(cleanName)}`;
    const res = await fetchWithTimeout(url, { headers, timeoutMs: 8000, fetchFn });
    if (!res.ok) return null;
    const data = (await res.json()) as ScryfallCardPayload;
    return extractScryfallPriceCents(data, finish);
  } catch {
    return null;
  }
}

function scoreTcgdexCandidate(
  candidate: { id?: string; localId?: string; name?: string },
  targetName: string,
  targetSetLower: string,
  targetNum: string
): number {
  let score = 0;
  const nameLower = (candidate.name ?? "").trim().toLowerCase();
  if (nameLower === targetName) score += 40;
  else if (nameLower.includes(targetName)) score += 15;

  const candidateNum = normalizeCardNumber(candidate.localId ?? candidate.id?.split("-").pop());
  if (targetNum && candidateNum === targetNum) score += 50;

  if (targetSetLower) {
    const compactSet = targetSetLower.replace(/[^a-z0-9]/g, "");
    const idLower = (candidate.id ?? "").toLowerCase();
    const idPrefix = idLower.split("-")[0] ?? "";
    if (idPrefix && compactSet.includes(idPrefix)) score += 30;
  }
  return score;
}

/**
 * Looks up Pokémon card market value (in integer cents) from TCGdex's free zero-key REST API.
 * Scores candidates by exact name, card number (`localId`), and set prefix before fetching details.
 * Uses TCGplayer USD pricing first, falling back to Cardmarket EUR * 1.08 if needed.
 */
export async function lookupTcgdexMarketCents(
  name: string,
  options: {
    setName?: string;
    setCode?: string;
    cardNumber?: string;
    externalId?: string;
    language?: string;
    finish?: string;
    fetchFn?: typeof fetch;
  } = {}
): Promise<number | null> {
  try {
    const fetchFn = options.fetchFn ?? fetch;
    const lang = /^[a-z]{2}(?:-[a-z]{2})?$/i.test((options.language ?? "").trim())
      ? (options.language ?? "en").trim().toLowerCase()
      : "en";
    const extId = (options.externalId ?? "").trim();
    const cleanName = stripCardNameSuffixes(name);
    const targetName = cleanName.toLowerCase();
    const targetSetLower = (options.setCode || options.setName || "").trim().toLowerCase();
    const targetNum = normalizeCardNumber(options.cardNumber);

    let bestId = extId && /^[a-z0-9-]+$/i.test(extId) && extId.includes("-") ? extId : "";
    if (!bestId) {
      const searchUrl = `https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/cards?name=${encodeURIComponent(cleanName)}`;
      const listRes = await fetchWithTimeout(searchUrl, {
        headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
        timeoutMs: 8000,
        fetchFn,
      });
      if (!listRes.ok) return null;
      const list = (await listRes.json()) as Array<{ id?: string; localId?: string; name?: string }>;
      if (!Array.isArray(list) || list.length === 0) return null;

      const ranked = list
        .filter((c): c is { id: string; localId?: string; name?: string } => Boolean(c?.id))
        .map((c) => ({
          card: c,
          score: scoreTcgdexCandidate(c, targetName, targetSetLower, targetNum),
        }))
        .sort((a, b) => b.score - a.score);

      bestId = ranked[0]?.card?.id ?? "";
    }
    if (!bestId) return null;

    const detailUrl = `https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/cards/${encodeURIComponent(bestId)}`;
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

interface TcgCsvSetCachePayload {
  products: TcgCsvProduct[];
  prices: TcgCsvPrice[];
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
    try {
      return JSON.parse(cached.payloadJson) as TcgCsvSetCachePayload;
    } catch {
      // Fall through and refresh
    }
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
  return normalizeCardNumber(numEntry?.value);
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
  else if (prodLower.startsWith(`${targetNameLower} -`) || prodLower.startsWith(`${targetNameLower} (`)) {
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

  const wantedSubType = params.finish === "foil" ? "Foil" : "Normal";
  const pricesByProduct = new Map<number, TcgCsvPrice>();
  for (const p of setData.prices) {
    const prev = pricesByProduct.get(p.productId);
    if (!prev || p.subTypeName === wantedSubType) {
      pricesByProduct.set(p.productId, p);
    }
  }

  const targetNameLower = stripCardNameSuffixes(params.name).toLowerCase();
  const nameTokens = targetNameLower.split(/\s+/).filter((t) => t.length >= 2);
  if (nameTokens.length === 0) return null;
  const targetNum = normalizeCardNumber(params.cardNumber);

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

interface YgoProDeckPriceRow {
  tcgplayer_price?: string;
  ebay_price?: string;
  cardmarket_price?: string;
}

interface YgoProDeckSetRow {
  set_name?: string;
  set_code?: string;
  set_price?: string;
}

interface YgoProDeckCardRow {
  id?: number;
  name?: string;
  card_sets?: YgoProDeckSetRow[];
  card_prices?: YgoProDeckPriceRow[];
}

function parseYgoPriceCents(raw: string | undefined): number | null {
  if (!raw) return null;
  const val = Number.parseFloat(raw);
  if (!Number.isFinite(val) || val <= 0 || val > 100_000) return null;
  return Math.round(val * 100);
}

/**
 * Queries YGOPRODeck's free cardinfo API for Yu-Gi-Oh! market value (integer cents).
 * Prefers exact `externalId` lookup when numeric, then set-code/name-matched `set_price`,
 * then `tcgplayer_price` → `ebay_price` → `cardmarket_price`.
 */
export async function lookupYgoProDeckMarketCents(
  name: string,
  options: {
    setName?: string;
    setCode?: string;
    cardNumber?: string;
    externalId?: string;
    fetchFn?: typeof fetch;
  } = {}
): Promise<number | null> {
  const fetchFn = options.fetchFn ?? fetch;
  const extId = (options.externalId ?? "").trim();
  const cleanName = stripCardNameSuffixes(name);
  const url = /^\d+$/.test(extId)
    ? `https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${encodeURIComponent(extId)}`
    : `https://db.ygoprodeck.com/api/v7/cardinfo.php?name=${encodeURIComponent(cleanName)}`;

  try {
    const res = await fetchWithTimeout(url, { timeoutMs: 8000, fetchFn });
    if (!res.ok) return null;
    const payload = (await res.json()) as { data?: YgoProDeckCardRow[] };
    const card = payload.data?.[0];
    if (!card) return null;

    // 1. Prefer exact printing `set_price` when setCode / cardNumber / setName matches
    const targetCode = (options.cardNumber || options.setCode || "").trim().toLowerCase();
    const targetSet = (options.setName || "").trim().toLowerCase();
    if (Array.isArray(card.card_sets) && (targetCode || targetSet)) {
      const exactSet = card.card_sets.find((s) => {
        const sCode = (s.set_code ?? "").trim().toLowerCase();
        const sName = (s.set_name ?? "").trim().toLowerCase();
        if (targetCode && sCode && (sCode === targetCode || sCode.startsWith(`${targetCode}-`))) {
          return true;
        }
        return Boolean(targetSet && sName && (sName === targetSet || sName.includes(targetSet)));
      });
      const setPriceCents = parseYgoPriceCents(exactSet?.set_price);
      if (setPriceCents !== null) return setPriceCents;
    }

    // 2. Fall back to card-level marketplace prices
    const prices = card.card_prices?.[0];
    if (!prices) return null;
    return (
      parseYgoPriceCents(prices.tcgplayer_price) ??
      parseYgoPriceCents(prices.ebay_price) ??
      parseYgoPriceCents(prices.cardmarket_price)
    );
  } catch {
    return null;
  }
}
