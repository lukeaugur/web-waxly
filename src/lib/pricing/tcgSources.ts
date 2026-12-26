import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogPriceCache } from "@/db/schema";
import { fetchWithTimeout } from "@/lib/http";
export { lookupTcgCsvBreakdown, lookupTcgCsvMarketCents } from "./tcgcsv";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

interface ScryfallCardPayload {
  name?: string;
  set_name?: string;
  collector_number?: string;
  prices?: { usd?: string | null; usd_foil?: string | null; usd_etched?: string | null };
}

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
    const vals = Object.entries(map)
      .filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v > 0)
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([, v]) => v);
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
