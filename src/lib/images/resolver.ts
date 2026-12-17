import type { WaxlyDb } from "@/db";
import { searchCatalogCards } from "@/lib/catalog/queries";
import { fetchWithTimeout } from "@/lib/http";
import { searchPokemonCards } from "@/lib/pokemonCatalog";
import { searchScryfallCards, type ScryfallSearchMatch } from "@/lib/scryfall";
import { getEffectiveSetting } from "@/lib/settings";
import { buildTheCardApiQuery, lookupTheCardApiPricing } from "@/lib/thecardapi";
import type { CardCategory } from "@/lib/validation";

export type ImageCandidateSource =
  | "catalog"
  | "scryfall"
  | "pokemontcg"
  | "tcgdex"
  | "thecardapi"
  | "serper";

export interface ImageCandidate {
  url: string;
  source: ImageCandidateSource;
  sourceLabel: string;
  title: string;
  subtitle?: string;
}

export interface CardImageLookupTarget {
  category: CardCategory;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
}

export interface ResolveCardImagesResult {
  candidates: ImageCandidate[];
  tier2Configured: boolean;
}

export interface ResolveCardImagesOptions {
  includeTier2?: boolean;
  limit?: number;
  fetchFn?: typeof fetch;
  scryfallSearchFn?: (query: string) => Promise<ScryfallSearchMatch[]>;
}

const IMAGE_LOOKUP_TIMEOUT_MS = 6_000;
const MAX_URL_LENGTH = 1000;

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /\.local$/i,
  /\.internal$/i,
];

/** Validates that an external card artwork URL is a safe public HTTPS URL. */
export function isSafeExternalImageUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
    return false;
  }

  return true;
}

interface TcgdexBriefCard {
  id: string;
  localId?: string;
  name: string;
  image?: string;
}

function normalizeCardSearchName(rawName: string): string {
  return rawName
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function searchTcgdexImages(
  card: CardImageLookupTarget,
  fetchFn: typeof fetch
): Promise<ImageCandidate[]> {
  const name = normalizeCardSearchName(card.name);
  if (!name) return [];

  try {
    const url = `https://api.tcgdex.net/v2/en/cards?name=${encodeURIComponent(name)}`;
    const res = await fetchWithTimeout(url, {
      timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
      fetchFn,
      headers: { Accept: "application/json", "User-Agent": "Waxly/0.1" },
    });
    if (!res.ok) return [];

    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows)) return [];

    const out: ImageCandidate[] = [];
    for (const row of rows) {
      const item = row as TcgdexBriefCard;
      if (!item?.image) continue;
      const candidateUrl = `${item.image.replace(/\/+$/, "")}/high.webp`;
      if (!isSafeExternalImageUrl(candidateUrl)) continue;
      out.push({
        url: candidateUrl,
        source: "tcgdex",
        sourceLabel: "TCGdex",
        title: item.name || name,
        subtitle: item.localId ? `#${item.localId}` : undefined,
      });
      if (out.length >= 8) break;
    }

    // Brief list entries on TCGdex sometimes omit `image`; fetch full details for top matches
    if (out.length === 0 && rows.length > 0) {
      const detailTasks = (rows.slice(0, 4) as TcgdexBriefCard[])
        .filter((item) => Boolean(item?.id))
        .map(async (item) => {
          try {
            const detailRes = await fetchWithTimeout(
              `https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(item.id)}`,
              {
                timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
                fetchFn,
                headers: { Accept: "application/json", "User-Agent": "Waxly/0.1" },
              }
            );
            if (!detailRes.ok) return null;
            const detail = (await detailRes.json()) as TcgdexBriefCard & {
              set?: { name?: string };
            };
            if (!detail?.image) return null;
            const candidateUrl = `${detail.image.replace(/\/+$/, "")}/high.webp`;
            if (!isSafeExternalImageUrl(candidateUrl)) return null;
            return {
              url: candidateUrl,
              source: "tcgdex" as const,
              sourceLabel: "TCGdex",
              title: detail.name || name,
              subtitle: [detail.set?.name, detail.localId ? `#${detail.localId}` : ""]
                .filter(Boolean)
                .join(" "),
            } satisfies ImageCandidate;
          } catch {
            return null;
          }
        });

      const details = await Promise.all(detailTasks);
      for (const d of details) {
        if (d) out.push(d);
      }
    }

    return out;
  } catch {
    return [];
  }
}

interface SerperImageItem {
  title?: string;
  imageUrl?: string;
  source?: string;
}

async function searchSerperImages(
  card: CardImageLookupTarget,
  apiKey: string,
  fetchFn: typeof fetch
): Promise<ImageCandidate[]> {
  const parts = [
    card.year ? String(card.year) : "",
    card.setName.trim(),
    card.name.trim(),
    card.cardNumber.trim() ? `#${card.cardNumber.trim()}` : "",
    "trading card",
  ].filter(Boolean);
  const query = parts.join(" ");
  if (!query) return [];

  try {
    const res = await fetchWithTimeout("https://google.serper.dev/images", {
      method: "POST",
      timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
      fetchFn,
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({ q: query, num: 8 }),
    });
    if (!res.ok) return [];

    const payload = (await res.json()) as { images?: SerperImageItem[] };
    const images = Array.isArray(payload.images) ? payload.images : [];
    const out: ImageCandidate[] = [];

    for (const item of images) {
      if (!isSafeExternalImageUrl(item.imageUrl)) continue;
      out.push({
        url: item.imageUrl.trim(),
        source: "serper",
        sourceLabel: "Web Search",
        title: item.title?.trim() || card.name,
        subtitle: item.source?.trim() || undefined,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function resolveTier1Candidates(
  db: WaxlyDb,
  userId: string,
  card: CardImageLookupTarget,
  options: {
    fetchFn: typeof fetch;
    scryfallSearchFn: (query: string) => Promise<ScryfallSearchMatch[]>;
  }
): Promise<ImageCandidate[]> {
  const candidates: ImageCandidate[] = [];

  // 1. Local catalog_cards (zero network latency)
  try {
    const localMatches = searchCatalogCards(db, {
      category: card.category,
      query: card.name,
      setName: card.setName || undefined,
      limit: 6,
    });
    for (const row of localMatches) {
      if (!isSafeExternalImageUrl(row.imageUrl)) continue;
      candidates.push({
        url: row.imageUrl.trim(),
        source: "catalog",
        sourceLabel: "Local Catalog",
        title: row.name,
        subtitle: [row.setName, row.cardNumber ? `#${row.cardNumber}` : ""].filter(Boolean).join(" "),
      });
    }
  } catch {
    // Non-fatal: continue to external Tier 1 sources
  }

  // 2. Category-specific public Tier 1 APIs
  const tier1Tasks: Promise<ImageCandidate[]>[] = [];
  const cleanName = normalizeCardSearchName(card.name) || card.name.trim();
  const normSet = card.setName.trim().toLowerCase();

  if (card.category === "mtg") {
    tier1Tasks.push(
      options
        .scryfallSearchFn(cleanName)
        .then((matches) => {
          const withImages = matches.filter((m) => isSafeExternalImageUrl(m.imageUrl));
          withImages.sort((a, b) => {
            const aMatch = normSet && a.setName.toLowerCase().includes(normSet) ? 0 : 1;
            const bMatch = normSet && b.setName.toLowerCase().includes(normSet) ? 0 : 1;
            return aMatch - bMatch;
          });
          return withImages.slice(0, 8).map((m) => ({
            url: m.imageUrl as string,
            source: "scryfall" as const,
            sourceLabel: "Scryfall",
            title: m.name,
            subtitle: [m.setName, m.cardNumber ? `#${m.cardNumber}` : ""]
              .filter(Boolean)
              .join(" "),
          }));
        })
        .catch(() => [])
    );
  } else if (card.category === "pokemon") {
    tier1Tasks.push(
      searchPokemonCards(cleanName, options.fetchFn)
        .then((matches) =>
          matches
            .filter((m) => isSafeExternalImageUrl(m.imageUrl))
            .slice(0, 6)
            .map((m) => ({
              url: m.imageUrl as string,
              source: "pokemontcg" as const,
              sourceLabel: "Pokémon TCG",
              title: m.name,
              subtitle: [m.setName, m.cardNumber ? `#${m.cardNumber}` : ""]
                .filter(Boolean)
                .join(" "),
            }))
        )
        .catch(() => [])
    );
    tier1Tasks.push(searchTcgdexImages(card, options.fetchFn));
  }

  // 3. TheCardAPI (when configured in Settings)
  let theCardApiKey = "";
  try {
    theCardApiKey = getEffectiveSetting(db, "thecardapi_api_key", userId).value.trim();
  } catch {
    theCardApiKey = "";
  }
  if (theCardApiKey) {
    const query = buildTheCardApiQuery({
      name: card.name,
      setName: card.setName,
      cardNumber: card.cardNumber,
      year: card.year,
    });
    tier1Tasks.push(
      lookupTheCardApiPricing({
        apiKey: theCardApiKey,
        query,
        platform: "all",
        fetchFn: options.fetchFn,
      })
        .then((result) =>
          result.sales
            .filter((item) => isSafeExternalImageUrl(item.imageUrl))
            .slice(0, 6)
            .map((item) => ({
              url: (item.imageUrl as string).trim(),
              source: "thecardapi" as const,
              sourceLabel: "TheCardAPI",
              title: item.title || card.name,
              subtitle: item.platform || undefined,
            }))
        )
        .catch(() => [])
    );
  }

  const resolvedLists = await Promise.all(tier1Tasks);
  for (const list of resolvedLists) {
    candidates.push(...list);
  }

  return candidates;
}

/**
 * Resolves external card artwork candidates across Tier 1 (local catalog + public card APIs)
 * and optional Tier 2 (Serper Google Images when configured).
 */
export async function resolveCardImageCandidates(
  db: WaxlyDb,
  userId: string,
  card: CardImageLookupTarget,
  options: ResolveCardImagesOptions = {}
): Promise<ResolveCardImagesResult> {
  const fetchFn = options.fetchFn ?? fetch;
  const scryfallSearchFn = options.scryfallSearchFn ?? searchScryfallCards;
  const limit = Math.max(1, Math.min(24, options.limit ?? 12));

  const allowTier2 = options.includeTier2 !== false;
  const serperApiKey = allowTier2
    ? getEffectiveSetting(db, "serper_api_key", userId).value.trim()
    : "";
  const tier2Configured = Boolean(serperApiKey);

  const tier1 = await resolveTier1Candidates(db, userId, card, { fetchFn, scryfallSearchFn });

  const combined = [...tier1];
  const shouldQueryTier2 =
    allowTier2 && tier2Configured && (options.includeTier2 === true || tier1.length < 3);
  if (shouldQueryTier2) {
    const tier2 = await searchSerperImages(card, serperApiKey, fetchFn);
    combined.push(...tier2);
  }

  const deduped: ImageCandidate[] = [];
  const seenUrls = new Set<string>();
  for (const candidate of combined) {
    const normalized = candidate.url.trim();
    if (!normalized || seenUrls.has(normalized)) continue;
    seenUrls.add(normalized);
    deduped.push({ ...candidate, url: normalized });
    if (deduped.length >= limit) break;
  }

  return {
    candidates: deduped,
    tier2Configured,
  };
}
