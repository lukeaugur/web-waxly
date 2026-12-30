import { and, desc, eq, gte, ne } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, sales } from "@/db/schema";
import { fetchWithTimeout } from "@/lib/http";
import type { CardCategory } from "@/lib/validation";

const SCRAPER_HEADERS = {
  "User-Agent": "Waxly/1.0 (self-hosted collector vault)",
  Accept: "text/html,application/json",
};

const COMP_PACED_MIN_DELAY_MS = 600;
const COMP_PACED_JITTER_MS = 500;
const HOST_COOLDOWN_MS = 10 * 60 * 1000;
const HOST_RATE_LIMIT_THRESHOLD = 3;

let compQueue: Promise<void> = Promise.resolve();
let lastCompRequestAt = 0;
const hostRateLimitState = new Map<string, { consecutive: number; pausedUntil: number }>();

function runPacedComp<T>(fn: () => Promise<T>): Promise<T> {
  const next = compQueue.then(async () => {
    const targetGap = COMP_PACED_MIN_DELAY_MS + Math.floor(Math.random() * COMP_PACED_JITTER_MS);
    const elapsed = Date.now() - lastCompRequestAt;
    if (lastCompRequestAt > 0 && elapsed < targetGap) {
      await new Promise<void>((resolve) => setTimeout(resolve, targetGap - elapsed));
    }
    lastCompRequestAt = Date.now();
    return fn();
  });
  compQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function getHostKey(url: string): string {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return url;
  }
}

function isHostCoolingDown(host: string): boolean {
  const state = hostRateLimitState.get(host);
  if (!state) return false;
  if (state.pausedUntil > Date.now()) return true;
  if (state.pausedUntil > 0) {
    hostRateLimitState.delete(host);
  }
  return false;
}

function recordHostOutcome(host: string, rateLimited: boolean): void {
  if (!rateLimited) {
    hostRateLimitState.delete(host);
    return;
  }
  const prev = hostRateLimitState.get(host) ?? { consecutive: 0, pausedUntil: 0 };
  const consecutive = prev.consecutive + 1;
  const pausedUntil =
    consecutive >= HOST_RATE_LIMIT_THRESHOLD ? Date.now() + HOST_COOLDOWN_MS : 0;
  hostRateLimitState.set(host, { consecutive, pausedUntil });
}

const COMP_NOISE_RE =
  /\b(subtotal|cart|checkout|promo\s+code|lot\s+of|random\s+lot|digital|break|case\s+break|pick\s+your|mystery|repack|hobby\s+box|blaster\s+box|sealed\s+box|empty\s+box|fat\s+pack|value\s+pack|booster\s+pack|reprint|custom\s+card|proxy|art\s+card|display\s+case|toploader|binder|sleeve|graded\s+guard|sticker)\b/i;

function parseSingleUsdToCents(raw: string): number | null {
  const cleaned = raw.replace(/[,$\s]/g, "");
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0 || val > 1_000_000) return null;
  return Math.round(val * 100);
}

/**
 * Extracts plausible card comp prices from HTML or JSON responses without scraping
 * shipping fees, navigation chrome, or script payloads.
 */
export function extractCompPricesFromHtml(raw: string, limit = 10): number[] {
  if (!raw || raw.toLowerCase().includes("cf-browser-verification")) return [];

  // 1. JSON payload fast path (e.g. structured 130point / mock endpoints)
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const jsonMatches = trimmed.matchAll(
        /"(?:salePrice|soldPrice|bestOfferPrice|price|amount)"\s*:\s*"?\$?([0-9][0-9,]*(?:\.[0-9]{1,2})?)"?/gi
      );
      const out: number[] = [];
      for (const m of jsonMatches) {
        const cents = parseSingleUsdToCents(m[1]);
        if (cents !== null) out.push(cents);
        if (out.length >= limit) break;
      }
      return out;
    } catch {
      return [];
    }
  }

  // 2. Strip non-listing chrome before scanning row-level blocks
  const cleaned = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*[^>]*>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*[^>]*>/gi, " ")
    .replace(/<header\b[^>]*>[\s\S]*?<\/header\s*[^>]*>/gi, " ")
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer\s*[^>]*>/gi, " ")
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav\s*[^>]*>/gi, " ");

  const blocks: string[] = [];
  for (const m of cleaned.matchAll(/<(tr|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    blocks.push(m[2]);
  }
  if (blocks.length === 0) {
    // Fall back to explicit listing/price containers if no <tr>/<li> exists
    for (const m of cleaned.matchAll(
      /<(?:div|span)\b[^>]*class="[^"]*(?:price|sale|sold|listing|item)[^"]*"[^>]*>([\s\S]*?)<\/(?:div|span)>/gi
    )) {
      blocks.push(m[1]);
    }
  }
  if (blocks.length === 0) {
    for (const m of cleaned.matchAll(/<div\b[^>]*>([\s\S]*?)<\/div>/gi)) {
      blocks.push(m[1]);
    }
  }

  const out: number[] = [];
  const priceRe = /\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/g;

  for (const block of blocks) {
    const plain = block.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!plain || COMP_NOISE_RE.test(plain)) continue;
    for (const m of plain.matchAll(priceRe)) {
      const idx = m.index ?? 0;
      const before = plain.slice(Math.max(0, idx - 24), idx).toLowerCase();
      const after = plain.slice(idx + m[0].length, idx + m[0].length + 14).toLowerCase();
      if (/\b(?:ship|shipping|delivery|tax|fee|save|off|plus)\b/.test(before)) continue;
      if (/^\s*(?:shipping|ship|delivery|tax)\b/.test(after)) continue;
      const cents = parseSingleUsdToCents(m[1]);
      if (cents !== null) {
        out.push(cents);
        break; // At most one primary price per listing row
      }
    }
    if (out.length >= limit) break;
  }

  return out;
}

async function fetchHtmlCompCents(
  url: string,
  options: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
    limit?: number;
    fetchFn?: typeof fetch;
  } = {}
): Promise<number[]> {
  const isRealFetch = !options.fetchFn || options.fetchFn === fetch;
  const host = getHostKey(url);
  if (isRealFetch && isHostCoolingDown(host)) {
    return [];
  }

  const execute = async () =>
    fetchWithTimeout(url, {
      method: options.method ?? "GET",
      headers: { ...SCRAPER_HEADERS, ...(options.headers ?? {}) },
      body: options.body,
      timeoutMs: 8000,
      fetchFn: options.fetchFn ?? fetch,
    });

  try {
    const res = isRealFetch ? await runPacedComp(execute) : await execute();
    if (res.status === 429 || res.status === 403) {
      if (isRealFetch) recordHostOutcome(host, true);
      return [];
    }
    if (!res.ok) return [];
    const html = await res.text();
    if (isRealFetch) {
      const challenged = /cf-browser-verification|captcha|too many requests/i.test(html);
      recordHostOutcome(host, challenged);
      if (challenged) return [];
    }
    return extractCompPricesFromHtml(html, options.limit ?? 10);
  } catch {
    return [];
  }
}

/** Queries 130point's public sold-comp endpoint for recent eBay + Best Offer sales. */
export async function fetch130PointSoldCents(
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<number[]> {
  return fetchHtmlCompCents("https://back.130point.com/cards/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ query, sort: "EndTimeSoonest" }).toString(),
    limit: 12,
    fetchFn,
  });
}

/** Queries COMC public fixed-price active listings (unadjusted asking prices in cents). */
export async function fetchComcListedCents(
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<number[]> {
  return fetchHtmlCompCents(
    `https://www.comc.com/Cards,=${encodeURIComponent(query)}`,
    { limit: 10, fetchFn }
  );
}

/** Queries PSA Auction Prices Realized public search for graded slab hammer prices. */
export async function fetchPsaAprCents(
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<number[]> {
  return fetchHtmlCompCents(
    `https://www.psacard.com/auctionprices/search?q=${encodeURIComponent(query)}`,
    { limit: 10, fetchFn }
  );
}

/**
 * Feedback loop from Waxly's own `sales` ledger: returns recent realized unit sale prices
 * (`sales.salePriceCents` is already stored per unit).
 */
export function lookupLocalSalesCents(
  db: WaxlyDb,
  params: {
    userId: string;
    category: CardCategory;
    cardName: string;
    setName?: string;
    maxAgeMs?: number;
    nowMs?: number;
  }
): number[] {
  const conditions = [
    eq(sales.userId, params.userId),
    eq(sales.category, params.category),
    eq(sales.cardName, params.cardName),
  ];
  if (params.setName?.trim()) {
    conditions.push(eq(sales.setName, params.setName.trim()));
  }
  if (params.maxAgeMs && params.maxAgeMs > 0) {
    const cutoff = (params.nowMs ?? Date.now()) - params.maxAgeMs;
    conditions.push(gte(sales.soldAt, cutoff));
  }

  const rows = db
    .select({ salePriceCents: sales.salePriceCents })
    .from(sales)
    .where(and(...conditions))
    .orderBy(desc(sales.soldAt))
    .limit(10)
    .all();

  return rows.map((r) => r.salePriceCents).filter((c) => c > 0);
}

/**
 * Base-card anchor fallback: looks up another priced copy of the same card name/category
 * in the user's vault (e.g. Base or Raw) so unpriced parallels or slabs don't sit at $0.00.
 */
export function lookupBaseCardAnchorCents(
  db: WaxlyDb,
  params: {
    userId: string;
    excludeCardId: string;
    category: CardCategory;
    name: string;
    preferRaw?: boolean;
  }
): number | null {
  const candidates = db
    .select({
      marketValueCents: cards.marketValueCents,
      condition: cards.condition,
    })
    .from(cards)
    .where(
      and(
        eq(cards.userId, params.userId),
        eq(cards.category, params.category),
        eq(cards.name, params.name),
        ne(cards.id, params.excludeCardId)
      )
    )
    .all()
    .filter((c) => c.marketValueCents > 0);

  if (candidates.length === 0) return null;
  if (params.preferRaw) {
    const raw = candidates.find((c) => c.condition !== "GRADED");
    if (raw) return raw.marketValueCents;
  }
  return candidates[0].marketValueCents;
}
