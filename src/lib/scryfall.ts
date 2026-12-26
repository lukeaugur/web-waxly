import { fetchWithTimeout, readJsonSafe } from "./http";
import { tryParseDollarsToCents } from "./portfolio";

export interface ScryfallApiCard {
  id: string;
  name: string;
  set_name: string;
  collector_number: string;
  released_at?: string;
  image_uris?: {
    small?: string;
    normal?: string;
  };
  card_faces?: Array<{
    image_uris?: {
      small?: string;
      normal?: string;
    };
  }>;
  prices?: {
    usd?: string | null;
    usd_foil?: string | null;
    usd_etched?: string | null;
  };
}

export interface ScryfallSearchMatch {
  scryfallId: string;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  imageUrl: string | null;
  usdCents: number | null;
  usdFoilCents: number | null;
}

export function mapScryfallCardToMatch(card: ScryfallApiCard): ScryfallSearchMatch {
  const year = card.released_at ? Number(card.released_at.slice(0, 4)) : null;
  const imageUrl =
    card.image_uris?.normal ??
    card.image_uris?.small ??
    card.card_faces?.[0]?.image_uris?.normal ??
    card.card_faces?.[0]?.image_uris?.small ??
    null;

  const usdCents = card.prices?.usd ? tryParseDollarsToCents(card.prices.usd) : null;
  const usdFoilCents = card.prices?.usd_foil ? tryParseDollarsToCents(card.prices.usd_foil) : null;

  return {
    scryfallId: card.id,
    name: card.name,
    setName: card.set_name,
    cardNumber: card.collector_number,
    year: year && Number.isFinite(year) ? year : null,
    imageUrl,
    usdCents,
    usdFoilCents,
  };
}

export const SCRYFALL_HEADERS = {
  Accept: "application/json",
  "User-Agent": "Waxly/0.1 (local-first card organizer)",
} as const;

const SCRYFALL_TIMEOUT_MS = 8_000;

const SCRYFALL_CACHE_TTL_MS = 5 * 60 * 1000;
const SCRYFALL_CACHE_MAX_ENTRIES = 100;
const scryfallSearchCache = new Map<
  string,
  { expiresAt: number; results: ScryfallSearchMatch[] }
>();

function setBoundedScryfallCache(cacheKey: string, results: ScryfallSearchMatch[]) {
  if (scryfallSearchCache.size >= SCRYFALL_CACHE_MAX_ENTRIES) {
    const oldestKey = scryfallSearchCache.keys().next().value;
    if (oldestKey !== undefined) scryfallSearchCache.delete(oldestKey);
  }
  scryfallSearchCache.set(cacheKey, {
    expiresAt: Date.now() + SCRYFALL_CACHE_TTL_MS,
    results,
  });
}

export async function searchScryfallCards(query: string): Promise<ScryfallSearchMatch[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = trimmed.toLowerCase();
  const cached = scryfallSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  const url = `https://api.scryfall.com/cards/search?q=${encodeURIComponent(trimmed)}&unique=prints`;
  const res = await fetchWithTimeout(url, {
    headers: SCRYFALL_HEADERS,
    timeoutMs: SCRYFALL_TIMEOUT_MS,
    next: { revalidate: 300 },
  });

  if (res.status === 404) {
    setBoundedScryfallCache(cacheKey, []);
    return [];
  }
  if (!res.ok) {
    throw new Error(`Scryfall API error (${res.status})`);
  }

  const data = await readJsonSafe<{ data?: ScryfallApiCard[] }>(res);
  const rawList = Array.isArray(data?.data) ? data.data : [];
  const results = rawList.slice(0, 8).map(mapScryfallCardToMatch);

  setBoundedScryfallCache(cacheKey, results);

  return results;
}
