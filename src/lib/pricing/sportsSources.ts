import { and, desc, eq, ne } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, sales } from "@/db/schema";
import { fetchWithTimeout } from "@/lib/http";
import { buildTheCardApiQuery, lookupTheCardApiPricing } from "@/lib/thecardapi";
import type { CardCategory } from "@/lib/validation";

const SCRAPER_HEADERS = {
  "User-Agent": "Waxly/1.0 (self-hosted collector vault)",
  Accept: "text/html,application/json",
};

function parseUsdStringsToCents(raw: string): number[] {
  const matches = raw.matchAll(/\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/g);
  const out: number[] = [];
  for (const m of matches) {
    const val = Number(m[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0 && val <= 1_000_000) {
      out.push(Math.round(val * 100));
    }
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
  try {
    const res = await fetchWithTimeout(url, {
      method: options.method ?? "GET",
      headers: { ...SCRAPER_HEADERS, ...(options.headers ?? {}) },
      body: options.body,
      timeoutMs: 8000,
      fetchFn: options.fetchFn ?? fetch,
    });
    if (!res.ok) return [];
    const html = await res.text();
    if (!html || html.toLowerCase().includes("cf-browser-verification")) return [];
    return parseUsdStringsToCents(html).slice(0, options.limit ?? 10);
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

/**
 * Queries COMC public fixed-price listings and applies a 0.85x ask-to-sold haircut
 * when a legacy caller needs an ask-derived estimate.
 */
export async function fetchComcMarketCents(
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<number[]> {
  const cents = await fetchComcListedCents(query, fetchFn);
  return cents.map((c) => Math.max(1, Math.round(c * 0.85)));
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

/** Optional CompSniper API lookup (when user configures compsniper_api_key). */
export async function fetchCompSniperCents(
  apiKey: string,
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<number[]> {
  if (!apiKey.trim()) return [];
  try {
    const url = `https://api.compsniper.com/v1/comps?q=${encodeURIComponent(query)}&limit=10`;
    const res = await fetchWithTimeout(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      timeoutMs: 8000,
      fetchFn,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      comps?: Array<{ price?: number; priceCents?: number }>;
    };
    const out: number[] = [];
    for (const c of data.comps ?? []) {
      if (typeof c.priceCents === "number" && c.priceCents > 0) out.push(Math.round(c.priceCents));
      else if (typeof c.price === "number" && c.price > 0) out.push(Math.round(c.price * 100));
    }
    return out;
  } catch {
    return [];
  }
}

/** Optional The Card API lookup (when user configures thecardapi_api_key). */
export async function fetchTheCardApiCents(params: {
  apiKey: string;
  name: string;
  year: number | null;
  setName: string;
  cardNumber: string;
  parallel?: string | null;
  gradeCompany?: string | null;
  gradeValue?: string | null;
  platform: "all" | "ebay" | "tcgplayer";
  fetchFn?: typeof fetch;
}): Promise<number[]> {
  if (!params.apiKey.trim()) return [];
  try {
    const query = buildTheCardApiQuery({
      name: params.name,
      year: params.year,
      setName: params.setName,
      cardNumber: params.cardNumber,
      parallel: params.parallel ?? null,
      gradeCompany: params.gradeCompany ?? null,
      gradeValue: params.gradeValue ?? null,
    });
    const res = await lookupTheCardApiPricing({
      apiKey: params.apiKey,
      query,
      platform: params.platform,
      limit: 10,
      fetchFn: params.fetchFn,
    });
    return res.sales.map((s) => s.priceCents).filter((c) => c > 0);
  } catch {
    return [];
  }
}

/**
 * Feedback loop from Waxly's own `sales` ledger: returns recent realized unit sale prices
 * for matching `(userId, category, cardName)`.
 */
export function lookupLocalSalesCents(
  db: WaxlyDb,
  params: { userId: string; category: CardCategory; cardName: string }
): number[] {
  const rows = db
    .select({ salePriceCents: sales.salePriceCents, quantity: sales.quantity })
    .from(sales)
    .where(
      and(
        eq(sales.userId, params.userId),
        eq(sales.category, params.category),
        eq(sales.cardName, params.cardName)
      )
    )
    .orderBy(desc(sales.soldAt))
    .limit(10)
    .all();

  return rows
    .map((r) => Math.round(r.salePriceCents / Math.max(1, r.quantity)))
    .filter((c) => c > 0);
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
