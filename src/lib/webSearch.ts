import type { WaxlyDb } from "@/db";
import { fetchWithTimeout } from "@/lib/http";
import { getEffectiveSetting } from "@/lib/settings";

export type WebSearchCategory = "general" | "images";

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  resolution?: string;
  source?: string;
}

export interface SearchWebOptions {
  category?: WebSearchCategory;
  limit?: number;
  fetchFn?: typeof fetch;
  bypassCache?: boolean;
}

interface SearxngJsonResult {
  title?: string;
  url?: string;
  content?: string;
  img_src?: string;
  thumbnail_src?: string;
  resolution?: string;
  engine?: string;
}

interface SearxngJsonResponse {
  results?: SearxngJsonResult[];
}

const SEARCH_TIMEOUT_MS = 6_000;
const SEARCH_CACHE_TTL_MS = 15 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 200;

const searchCache = new Map<string, { results: WebSearchResult[]; expiresAt: number }>();

export function clearWebSearchCache(): void {
  searchCache.clear();
}

export function getConfiguredSearxngUrl(db: WaxlyDb, userId: string = ""): string {
  const raw = getEffectiveSetting(db, "searxng_url", userId).value.trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/**
 * Queries the user's configured self-hosted SearXNG instance (`format=json`)
 * with a bounded 15-minute in-memory TTL cache.
 */
export async function searchWebWithSearxng(
  db: WaxlyDb,
  userId: string,
  query: string,
  options: SearchWebOptions = {}
): Promise<WebSearchResult[]> {
  const baseUrl = getConfiguredSearxngUrl(db, userId);
  const trimmedQuery = query.trim();
  if (!baseUrl || !trimmedQuery) return [];

  const category = options.category ?? "general";
  const limit = Math.max(1, Math.min(20, options.limit ?? 8));
  const cacheKey = `${baseUrl}::${category}::${trimmedQuery.toLowerCase()}`;
  const now = Date.now();

  if (!options.bypassCache) {
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.results.slice(0, limit);
    }
    if (cached) searchCache.delete(cacheKey);
  }

  const endpoint = `${baseUrl}/search?q=${encodeURIComponent(trimmedQuery)}&format=json&categories=${encodeURIComponent(category)}`;
  const res = await fetchWithTimeout(endpoint, {
    timeoutMs: SEARCH_TIMEOUT_MS,
    headers: { Accept: "application/json" },
    fetchFn: options.fetchFn,
  });

  if (!res.ok) return [];
  const data = (await res.json()) as SearxngJsonResponse;
  const rawResults = Array.isArray(data.results) ? data.results : [];

  const normalized: WebSearchResult[] = [];
  for (const item of rawResults) {
    const url = typeof item.url === "string" ? item.url.trim() : "";
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const thumb = typeof item.thumbnail_src === "string" ? item.thumbnail_src.trim() : "";
    const img =
      typeof item.img_src === "string" && item.img_src.trim()
        ? item.img_src.trim()
        : thumb;
    if (!url && !img) continue;
    normalized.push({
      title: title || url,
      url,
      snippet: typeof item.content === "string" ? item.content.trim() : "",
      ...(img ? { imageUrl: img } : {}),
      ...(thumb && thumb !== img ? { thumbnailUrl: thumb } : {}),
      ...(typeof item.resolution === "string" && item.resolution.trim()
        ? { resolution: item.resolution.trim() }
        : {}),
      ...(typeof item.engine === "string" ? { source: item.engine } : {}),
    });
  }

  if (searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey !== undefined) searchCache.delete(oldestKey);
  }
  searchCache.set(cacheKey, {
    results: normalized,
    expiresAt: now + SEARCH_CACHE_TTL_MS,
  });

  return normalized.slice(0, limit);
}
