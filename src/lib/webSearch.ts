import type { WaxlyDb } from "@/db";
import { fetchWithTimeout, readJsonSafe } from "@/lib/http";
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
  /** Serialize requests with a small jittered delay to avoid upstream rate limits/CAPTCHAs. */
  paced?: boolean;
  /** Optional callback triggered on HTTP 429, cooldown skip, or empty responses caused by rate limits/timeouts. */
  onRateLimit?: (retryAfterSeconds?: number) => void;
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
  unresponsive_engines?: Array<[string, string]>;
}

const SEARCH_TIMEOUT_MS = 6_000;
const SEARCH_CACHE_TTL_MS = 15 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 200;
const PACED_MIN_DELAY_MS = 800;
const PACED_JITTER_MS = 700;
const COOLDOWN_BASE_MS = 30_000;
const COOLDOWN_MAX_MS = 5 * 60 * 1000;

const searchCache = new Map<string, { results: WebSearchResult[]; expiresAt: number }>();
const cooldownByHost = new Map<string, { untilMs: number; strikeCount: number }>();
let searxngQueue: Promise<void> = Promise.resolve();
let lastPacedRequestAt = 0;

function recordRateLimitCooldown(baseUrl: string, nowMs: number = Date.now()): number {
  const prev = cooldownByHost.get(baseUrl);
  const strikeCount = (prev?.strikeCount ?? 0) + 1;
  const durationMs = Math.min(COOLDOWN_MAX_MS, COOLDOWN_BASE_MS * 2 ** (strikeCount - 1));
  cooldownByHost.set(baseUrl, { untilMs: nowMs + durationMs, strikeCount });
  return Math.ceil(durationMs / 1000);
}

/** Returns remaining SearXNG cooldown seconds for a host, or 0 if not cooling down. */
export function getSearxngCooldownSeconds(baseUrl: string, nowMs: number = Date.now()): number {
  const entry = cooldownByHost.get(baseUrl);
  if (!entry) return 0;
  const remainingMs = entry.untilMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}

function runPaced<T>(fn: () => Promise<T>): Promise<T> {
  const next = searxngQueue.then(async () => {
    const targetGap = PACED_MIN_DELAY_MS + Math.floor(Math.random() * PACED_JITTER_MS);
    const elapsed = Date.now() - lastPacedRequestAt;
    if (lastPacedRequestAt > 0 && elapsed < targetGap) {
      await new Promise<void>((resolve) => setTimeout(resolve, targetGap - elapsed));
    }
    lastPacedRequestAt = Date.now();
    return fn();
  });
  searxngQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function clearWebSearchCache(): void {
  searchCache.clear();
  cooldownByHost.clear();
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

  const activeCooldownSec = getSearxngCooldownSeconds(baseUrl, now);
  if (activeCooldownSec > 0) {
    options.onRateLimit?.(activeCooldownSec);
    return [];
  }

  const endpoint = `${baseUrl}/search?q=${encodeURIComponent(trimmedQuery)}&format=json&categories=${encodeURIComponent(category)}`;
  const execute = async () =>
    fetchWithTimeout(endpoint, {
      timeoutMs: SEARCH_TIMEOUT_MS,
      headers: { Accept: "application/json" },
      fetchFn: options.fetchFn,
    });
  const res = options.paced ? await runPaced(execute) : await execute();

  if (res.status === 429) {
    const retryAfterSec = recordRateLimitCooldown(baseUrl);
    options.onRateLimit?.(retryAfterSec);
    return [];
  }
  if (!res.ok) return [];
  const data = await readJsonSafe<SearxngJsonResponse>(res);
  if (!data) return [];
  const rawResults = Array.isArray(data.results) ? data.results : [];
  if (
    rawResults.length === 0 &&
    Array.isArray(data.unresponsive_engines) &&
    data.unresponsive_engines.some(
      (entry) =>
        Array.isArray(entry) &&
        typeof entry[1] === "string" &&
        /too many requests|captcha|suspended|timeout/i.test(entry[1])
    )
  ) {
    const retryAfterSec = recordRateLimitCooldown(baseUrl);
    options.onRateLimit?.(retryAfterSec);
    return [];
  }

  if (rawResults.length > 0) {
    cooldownByHost.delete(baseUrl);
  }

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
