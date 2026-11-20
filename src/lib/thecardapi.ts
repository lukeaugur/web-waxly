import { calculateLiquidityScore, type LiquidityScore } from "./intelligence";

export const THECARDAPI_SALES_URL = "https://www.thecardapi.com/api/v1/market/sales";

export interface TheCardApiSale {
  id: string;
  title: string;
  priceCents: number;
  originalPriceCents: number | null;
  currency: string;
  soldAt: string;
  platform: string;
  grade: string | null;
  url: string | null;
}

export interface TheCardApiPricingSummary {
  sampleCount: number;
  medianCents: number;
  averageCents: number;
  lowCents: number;
  highCents: number;
}

export interface TheCardApiLookupResult {
  query: string;
  platform: string;
  summary: TheCardApiPricingSummary;
  liquidity?: LiquidityScore;
  sales: TheCardApiSale[];
  rateLimitRemaining: number | null;
}

export class TheCardApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "TheCardApiError";
    this.status = status;
  }
}

export function buildTheCardApiQuery(input: {
  name: string;
  year?: number | null;
  setName?: string | null;
  cardNumber?: string | null;
}): string {
  const parts: string[] = [];
  if (input.year) parts.push(String(input.year));
  if (input.setName?.trim()) parts.push(input.setName.trim());
  if (input.name.trim()) parts.push(input.name.trim());
  if (input.cardNumber?.trim()) parts.push(`#${input.cardNumber.trim().replace(/^#/, "")}`);
  return parts.join(" ").trim();
}

export function calculateMedianCents(sortedCents: number[]): number {
  if (sortedCents.length === 0) return 0;
  const mid = Math.floor(sortedCents.length / 2);
  if (sortedCents.length % 2 === 1) {
    return sortedCents[mid];
  }
  return Math.round((sortedCents[mid - 1] + sortedCents[mid]) / 2);
}

interface RawSaleRecord {
  id?: string | number;
  title?: string;
  listing_title?: string;
  player?: string;
  card_name?: string;
  set?: string;
  set_name?: string;
  card_set?: string;
  price?: number | string | null;
  price_usd?: number | string | null;
  original_price?: number | string | null;
  currency?: string;
  sold_at?: string | null;
  sale_date?: string | null;
  date?: string | null;
  platform?: string;
  source?: string;
  grade?: string | null;
  url?: string | null;
  listing_url?: string | null;
}

function parseDollarsFieldToCents(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export async function lookupTheCardApiPricing(options: {
  apiKey: string;
  query: string;
  platform?: "all" | "ebay" | "tcgplayer";
  limit?: number;
  fetchFn?: typeof fetch;
}): Promise<TheCardApiLookupResult> {
  const query = options.query.trim();
  if (!query) {
    throw new TheCardApiError("Search query is required", 400);
  }

  const limit = Math.min(Math.max(options.limit ?? 15, 1), 50);
  const platform = options.platform ?? "all";
  const url = new URL(THECARDAPI_SALES_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(limit));
  if (platform !== "all") {
    url.searchParams.set("platform", platform);
  }

  const doFetch = options.fetchFn ?? fetch;
  const res = await doFetch(url.toString(), {
    method: "GET",
    headers: {
      "x-market-api-key": options.apiKey,
      Accept: "application/json",
    },
  });

  const rateLimitHeader = res.headers.get("x-ratelimit-remaining");
  const rateLimitRemaining =
    rateLimitHeader !== null && /^\d+$/.test(rateLimitHeader)
      ? Number.parseInt(rateLimitHeader, 10)
      : null;

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new TheCardApiError("Invalid or unauthorized TheCardAPI key", res.status);
    }
    if (res.status === 429) {
      throw new TheCardApiError("TheCardAPI daily rate limit reached", 429);
    }
    throw new TheCardApiError(`TheCardAPI request failed (${res.status})`, res.status);
  }

  const payload = (await res.json()) as {
    data?: RawSaleRecord[];
    sales?: RawSaleRecord[];
    results?: RawSaleRecord[];
  };
  const rawList = payload.data ?? payload.sales ?? payload.results ?? [];

  const sales: TheCardApiSale[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    const priceCents =
      parseDollarsFieldToCents(item.price_usd) ??
      parseDollarsFieldToCents(item.price) ??
      parseDollarsFieldToCents(item.original_price);
    if (priceCents === null || priceCents <= 0) continue;

    const title =
      item.title ||
      item.listing_title ||
      [item.player || item.card_name, item.card_set || item.set || item.set_name]
        .filter(Boolean)
        .join(" — ") ||
      query;

    sales.push({
      id: String(item.id ?? `sale-${i}`),
      title,
      priceCents,
      originalPriceCents: parseDollarsFieldToCents(item.original_price),
      currency: (item.currency || "USD").toUpperCase(),
      soldAt: item.sold_at || item.sale_date || item.date || "",
      platform: item.platform || item.source || "marketplace",
      grade: item.grade ?? null,
      url: item.listing_url ?? item.url ?? null,
    });
  }

  const usdPrices = sales
    .filter((s) => s.currency === "USD")
    .map((s) => s.priceCents)
    .sort((a, b) => a - b);
  const pricePool = usdPrices.length > 0 ? usdPrices : sales.map((s) => s.priceCents).sort((a, b) => a - b);

  const summary: TheCardApiPricingSummary =
    pricePool.length === 0
      ? { sampleCount: 0, medianCents: 0, averageCents: 0, lowCents: 0, highCents: 0 }
      : {
          sampleCount: pricePool.length,
          medianCents: calculateMedianCents(pricePool),
          averageCents: Math.round(pricePool.reduce((acc, v) => acc + v, 0) / pricePool.length),
          lowCents: pricePool[0],
          highCents: pricePool[pricePool.length - 1],
        };

  return {
    query,
    platform,
    summary,
    liquidity: calculateLiquidityScore(sales),
    sales: sales.slice(0, 10),
    rateLimitRemaining,
  };
}
