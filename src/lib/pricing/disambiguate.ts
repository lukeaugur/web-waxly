import type { WaxlyDb } from "@/db";
import { parseDollarsToCents } from "@/lib/portfolio";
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

export interface DisambiguateCardResponse {
  configured: boolean;
  match: DisambiguatedCardMatch | null;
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
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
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

/**
 * Uses self-hosted SearXNG web search to disambiguate a card's exact year, set, and number
 * and extract a raw market price hint from public price-guide snippets.
 */
export async function disambiguateCardFromWeb(
  db: WaxlyDb,
  userId: string,
  input: DisambiguateCardInput,
  options: { fetchFn?: typeof fetch } = {}
): Promise<DisambiguateCardResponse> {
  const searxngUrl = getConfiguredSearxngUrl(db, userId);
  if (!searxngUrl) {
    return { configured: false, match: null, results: [] };
  }

  const parts = [
    input.year ? String(input.year) : "",
    input.setName?.trim() || "",
    `"${input.name.trim()}"`,
    input.cardNumber?.trim() ? `#${input.cardNumber.trim()}` : "",
    input.visualHints?.trim() || "",
    input.category === "mtg" || input.category === "pokemon" ? "tcg price" : "trading card price",
  ].filter(Boolean);

  const query = parts.join(" ");
  const results = await searchWebWithSearxng(db, userId, query, {
    category: "general",
    limit: 6,
    fetchFn: options.fetchFn,
  });

  if (results.length === 0) {
    return { configured: true, match: null, results: [] };
  }

  const preferred =
    results.find(
      (r) =>
        r.url.includes("sportscardspro.com") ||
        r.url.includes("pricecharting.com") ||
        r.url.includes("scryfall.com") ||
        r.url.includes("tcgplayer.com")
    ) ?? results[0];

  const combinedText = `${preferred.title} ${preferred.snippet}`;
  const yearMatch = combinedText.match(YEAR_REGEX);
  const numMatch = combinedText.match(CARD_NUM_REGEX);
  const setName = extractSetNameFromTitle(preferred.title) ?? null;

  const allCents = results.flatMap((r) => extractRawDollarCents(`${r.title} ${r.snippet}`));
  const estimatedCents = median(allCents);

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
    results,
  };
}
