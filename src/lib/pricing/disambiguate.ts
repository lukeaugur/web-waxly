import type { WaxlyDb } from "@/db";
import { parseDollarsToCents } from "@/lib/portfolio";
import { computeMedian } from "@/lib/pricing/normalize";
import {
  getConfiguredSearxngUrl,
  searchWebWithSearxng,
  type WebSearchResult,
} from "@/lib/webSearch";
import type { CardCategory } from "@/lib/validation";

export interface DisambiguateCardInput {
  category: CardCategory;
  name: string;
  setName?: string;
  cardNumber?: string;
  year?: number | null;
  visualHints?: string;
}

export interface DisambiguatedCardMatch {
  year: number | null;
  setName: string | null;
  cardNumber: string | null;
  estimatedCents: number | null;
  sourceTitle: string;
  sourceUrl: string;
}

export interface DisambiguatedCardCandidate {
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  parallel?: string;
  estimatedCents: number | null;
  sourceTitle: string;
  sourceUrl: string;
}

export interface DisambiguateCardResponse {
  configured: boolean;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  match: DisambiguatedCardMatch | null;
  candidates: DisambiguatedCardCandidate[];
  results: WebSearchResult[];
}

const YEAR_REGEX = /\b(19[5-9]\d|20[0-3]\d)\b/;
const CARD_NUM_REGEX = /(?:#|No\.?\s*)([A-Z0-9-]{1,10})\b/i;
const DOLLAR_REGEX = /\$([0-9]{1,5}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/g;

const COMMON_BRANDS = [
  "Topps Chrome",
  "Topps Update",
  "Topps Heritage",
  "Topps",
  "Panini Prizm",
  "Panini Mosaic",
  "Panini Contenders Optic",
  "Panini Contenders",
  "Panini Donruss",
  "Panini Prestige",
  "Panini Select",
  "Panini Optic",
  "Fleer Showcase",
  "Fleer Tradition",
  "Fleer Ultra",
  "Fleer",
  "Upper Deck",
  "Bowman Chrome",
  "Bowman",
  "Donruss",
  "Score",
  "Leaf",
];

function extractRawDollarCents(text: string): number[] {
  const out: number[] = [];
  // Strip graded price clauses like "PSA 10 $90.00" or "PSA 9: $55" so raw estimate stays clean
  const cleaned = text.replace(/\b(?:PSA|BGS|CGC|SGC)\s*\d+(?:\.\d)?\s*[:-]?\s*\$[0-9,.]+/gi, "");
  for (const m of cleaned.matchAll(DOLLAR_REGEX)) {
    const raw = m[1]?.replace(/,/g, "");
    if (!raw) continue;
    const cents = parseDollarsToCents(raw);
    if (cents > 0 && cents <= 5_000_000) {
      out.push(cents);
    }
  }
  return out;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return computeMedian(sorted);
}

function extractSetNameFromTitle(title: string): string | null {
  for (const brand of COMMON_BRANDS) {
    const idx = title.toLowerCase().indexOf(brand.toLowerCase());
    if (idx !== -1) {
      return title.slice(idx, idx + brand.length);
    }
  }
  return null;
}

const TRUSTED_CARD_HOSTS = [
  "sportscardspro.com",
  "pricecharting.com",
  "scryfall.com",
  "tcgplayer.com",
  "tcdb.com",
];

function isTrustedCardHost(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return TRUSTED_CARD_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`)
    );
  } catch {
    return false;
  }
}

function buildDisambiguationQuery(input: DisambiguateCardInput, quoted: boolean): string {
  const trimmedName = input.name.trim();
  const nameToken = quoted ? `"${trimmedName}"` : trimmedName;
  const parts = [
    input.year ? String(input.year) : "",
    input.setName?.trim() || "",
    nameToken,
    input.cardNumber?.trim() ? `#${input.cardNumber.trim()}` : "",
    input.visualHints?.trim() || "",
    input.category === "mtg" || input.category === "pokemon" ? "tcg price" : "trading card price",
  ].filter(Boolean);
  return parts.join(" ");
}

function buildCandidatesFromResults(
  results: WebSearchResult[],
  input: DisambiguateCardInput
): DisambiguatedCardCandidate[] {
  const ranked = [...results].sort((a, b) => {
    const aScore = isTrustedCardHost(a.url) ? 1 : 0;
    const bScore = isTrustedCardHost(b.url) ? 1 : 0;
    return bScore - aScore;
  });

  const seen = new Set<string>();
  const candidates: DisambiguatedCardCandidate[] = [];

  for (const r of ranked) {
    const combinedText = `${r.title} ${r.snippet}`;
    const yearMatch = combinedText.match(YEAR_REGEX);
    const numMatch = combinedText.match(CARD_NUM_REGEX);
    const setName = extractSetNameFromTitle(r.title) ?? input.setName?.trim() ?? "";
    const year = yearMatch ? Number(yearMatch[1]) : (input.year ?? null);
    const cardNumber = numMatch ? numMatch[1] : (input.cardNumber?.trim() ?? "");
    const key = `${input.name.trim().toLowerCase()}|${setName.toLowerCase()}|${cardNumber.toLowerCase()}|${year ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const rowCents = extractRawDollarCents(combinedText);
    candidates.push({
      name: input.name.trim(),
      setName,
      cardNumber,
      year,
      estimatedCents: median(rowCents),
      sourceTitle: r.title,
      sourceUrl: r.url,
    });

    if (candidates.length >= 5) break;
  }

  return candidates;
}

/**
 * Uses self-hosted SearXNG web search to disambiguate a card's exact year, set, and number
 * and extract a raw market price hint from public price-guide snippets.
 */
export async function disambiguateCardFromWeb(
  db: WaxlyDb,
  userId: string,
  input: DisambiguateCardInput,
  options: { fetchFn?: typeof fetch; paced?: boolean } = {}
): Promise<DisambiguateCardResponse> {
  const searxngUrl = getConfiguredSearxngUrl(db, userId);
  if (!searxngUrl) {
    return { configured: false, match: null, candidates: [], results: [] };
  }

  let rateLimited = false;
  let retryAfterSeconds: number | undefined;
  const onRateLimit = (retrySec?: number) => {
    rateLimited = true;
    retryAfterSeconds = retrySec;
  };
  const usePaced = options.paced ?? true;

  let results = await searchWebWithSearxng(db, userId, buildDisambiguationQuery(input, true), {
    category: "general",
    limit: 6,
    paced: usePaced,
    onRateLimit,
    fetchFn: options.fetchFn,
  });

  // Noisy OCR strings can return 0 results when wrapped in exact quotes; retry unquoted once.
  if (results.length === 0 && !rateLimited) {
    results = await searchWebWithSearxng(db, userId, buildDisambiguationQuery(input, false), {
      category: "general",
      limit: 6,
      paced: usePaced,
      onRateLimit,
      fetchFn: options.fetchFn,
    });
  }

  if (results.length === 0) {
    return {
      configured: true,
      ...(rateLimited ? { rateLimited: true, retryAfterSeconds } : {}),
      match: null,
      candidates: [],
      results: [],
    };
  }

  const preferred = results.find((r) => isTrustedCardHost(r.url)) ?? results[0];
  const combinedText = `${preferred.title} ${preferred.snippet}`;
  const yearMatch = combinedText.match(YEAR_REGEX);
  const numMatch = combinedText.match(CARD_NUM_REGEX);
  const setName = extractSetNameFromTitle(preferred.title) ?? null;

  const allCents = results.flatMap((r) => extractRawDollarCents(`${r.title} ${r.snippet}`));
  const estimatedCents = median(allCents);
  const candidates = buildCandidatesFromResults(results, input);

  return {
    configured: true,
    match: {
      year: yearMatch ? Number(yearMatch[1]) : (input.year ?? null),
      setName: setName || input.setName?.trim() || null,
      cardNumber: numMatch ? numMatch[1] : (input.cardNumber?.trim() || null),
      estimatedCents,
      sourceTitle: preferred.title,
      sourceUrl: preferred.url,
    },
    candidates,
    results,
  };
}
