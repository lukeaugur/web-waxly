import type { PricerSaleRecord } from "@waxly/contracts";
import { fetchWithTimeout } from "./http";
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
  imageUrl?: string | null;
}

export interface TheCardApiPricingSummary {
  sampleCount: number;
  medianCents: number;
  rawMedianCents?: number;
  outliersRemoved?: number;
  confidence?: "tight" | "moderate" | "wide";
  averageCents: number;
  lowCents: number;
  highCents: number;
}

export interface PlatformArbitrage {
  ebayMedianCents: number;
  tcgplayerMedianCents: number;
  ebayNetCents: number;
  tcgplayerNetCents: number;
  recommendedPlatform: "ebay" | "tcgplayer" | "even";
  advantagePercent: number;
}

export interface TheCardApiLookupResult {
  query: string;
  platform: string;
  summary: TheCardApiPricingSummary;
  liquidity?: LiquidityScore;
  arbitrage?: PlatformArbitrage | null;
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
  parallel?: string | null;
  gradeCompany?: string | null;
  gradeValue?: string | null;
}): string {
  const parts: string[] = [];
  if (input.year) parts.push(String(input.year));
  if (input.setName?.trim()) parts.push(input.setName.trim());
  if (input.name.trim()) parts.push(input.name.trim());
  if (input.parallel?.trim()) parts.push(input.parallel.trim());
  if (input.cardNumber?.trim()) parts.push(`#${input.cardNumber.trim().replace(/^#/, "")}`);
  if (input.gradeCompany?.trim()) {
    const gradeStr = [input.gradeCompany.trim(), input.gradeValue?.trim()]
      .filter(Boolean)
      .join(" ");
    if (gradeStr) parts.push(gradeStr);
  }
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

export function filterOutlierCents(sortedCents: number[]): {
  cleaned: number[];
  outliersRemoved: number;
  confidence: "tight" | "moderate" | "wide";
} {
  if (sortedCents.length < 4) {
    const med = calculateMedianCents(sortedCents);
    const spread =
      med > 0 && sortedCents.length >= 2
        ? (sortedCents[sortedCents.length - 1] - sortedCents[0]) / med
        : 0;
    return {
      cleaned: sortedCents,
      outliersRemoved: 0,
      confidence: spread <= 0.25 ? "tight" : spread <= 0.6 ? "moderate" : "wide",
    };
  }

  const q1 = sortedCents[Math.floor(sortedCents.length * 0.25)];
  const q3 = sortedCents[Math.floor(sortedCents.length * 0.75)];
  const iqr = q3 - q1;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;

  const filtered = sortedCents.filter((v) => v >= lower && v <= upper);
  const cleaned = filtered.length >= 2 ? filtered : sortedCents;
  const outliersRemoved = sortedCents.length - cleaned.length;

  const med = calculateMedianCents(cleaned);
  const spread = med > 0 ? (cleaned[cleaned.length - 1] - cleaned[0]) / med : 0;
  const confidence = spread <= 0.3 ? "tight" : spread <= 0.65 ? "moderate" : "wide";

  return { cleaned, outliersRemoved, confidence };
}

export function calculatePlatformArbitrage(
  sales: Array<{ platform: string; currency: string; priceCents: number }>,
  ebayFeePct = 13.25,
  tcgFeePct = 12.75
): PlatformArbitrage | null {
  const ebayPrices = sales
    .filter((s) => s.platform.toLowerCase().includes("ebay") && s.priceCents > 0)
    .map((s) => s.priceCents)
    .sort((a, b) => a - b);
  const tcgPrices = sales
    .filter((s) => s.platform.toLowerCase().includes("tcgplayer") && s.priceCents > 0)
    .map((s) => s.priceCents)
    .sort((a, b) => a - b);

  if (ebayPrices.length === 0 || tcgPrices.length === 0) return null;

  const ebayMedianCents = calculateMedianCents(ebayPrices);
  const tcgplayerMedianCents = calculateMedianCents(tcgPrices);
  const ebayNetCents = Math.round(ebayMedianCents * (1 - ebayFeePct / 100));
  const tcgplayerNetCents = Math.round(tcgplayerMedianCents * (1 - tcgFeePct / 100));

  const diff = Math.abs(ebayNetCents - tcgplayerNetCents);
  const base = Math.min(ebayNetCents, tcgplayerNetCents);
  const advantagePercent = base > 0 ? Number(((diff / base) * 100).toFixed(1)) : 0;

  const recommendedPlatform: "ebay" | "tcgplayer" | "even" =
    advantagePercent < 2
      ? "even"
      : ebayNetCents > tcgplayerNetCents
        ? "ebay"
        : "tcgplayer";

  return {
    ebayMedianCents,
    tcgplayerMedianCents,
    ebayNetCents,
    tcgplayerNetCents,
    recommendedPlatform,
    advantagePercent,
  };
}

interface RawSaleRecord extends Partial<Omit<PricerSaleRecord, "id" | "price_cents" | "sold_at">> {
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
  price_cents?: number | null;
  priceCents?: number | null;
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
  image_url?: string | null;
  imageUrl?: string | null;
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
  endpointUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<TheCardApiLookupResult> {
  const query = options.query.trim();
  if (!query) {
    throw new TheCardApiError("Search query is required", 400);
  }

  const limit = Math.min(Math.max(options.limit ?? 15, 1), 50);
  const platform = options.platform ?? "all";
  const rawEndpoint = options.endpointUrl?.trim() || THECARDAPI_SALES_URL;
  let parsed: URL;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    throw new TheCardApiError("Invalid pricing endpoint URL", 400);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new TheCardApiError("Pricing endpoint URL must use http or https", 400);
  }
  if (parsed.username || parsed.password) {
    throw new TheCardApiError("Pricing endpoint URL must not contain credentials", 400);
  }
  const host = parsed.hostname.toLowerCase();
  const isLocalSidecar =
    host === "waxly-pricer" || host === "localhost" || host === "127.0.0.1";
  const isBlockedMetadataOrPrivate =
    host === "169.254.169.254" ||
    host === "metadata.google.internal" ||
    host === "0.0.0.0" ||
    host === "[::1]" ||
    host === "::1" ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host);
  if (!isLocalSidecar && (parsed.protocol !== "https:" || isBlockedMetadataOrPrivate)) {
    throw new TheCardApiError("Disallowed pricing endpoint URL", 400);
  }

  const url = new URL(`${parsed.origin}${parsed.pathname}`);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(limit));
  if (platform !== "all") {
    url.searchParams.set("platform", platform);
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.apiKey.trim()) {
    headers["x-market-api-key"] = options.apiKey.trim();
  }

  const res = await fetchWithTimeout(url.toString(), {
    method: "GET",
    headers,
    fetchFn: options.fetchFn,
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
    const directCents =
      typeof item.price_cents === "number" && Number.isFinite(item.price_cents)
        ? Math.round(item.price_cents)
        : typeof item.priceCents === "number" && Number.isFinite(item.priceCents)
          ? Math.round(item.priceCents)
          : null;
    const priceCents =
      directCents ??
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
      imageUrl: item.image_url ?? item.imageUrl ?? null,
    });
  }

  const usdPrices = sales
    .filter((s) => s.currency === "USD")
    .map((s) => s.priceCents)
    .sort((a, b) => a - b);
  const pricePool = usdPrices.length > 0 ? usdPrices : sales.map((s) => s.priceCents).sort((a, b) => a - b);

  const { cleaned, outliersRemoved, confidence } = filterOutlierCents(pricePool);
  const rawMedianCents = calculateMedianCents(pricePool);

  const summary: TheCardApiPricingSummary =
    pricePool.length === 0
      ? { sampleCount: 0, medianCents: 0, averageCents: 0, lowCents: 0, highCents: 0 }
      : {
          sampleCount: pricePool.length,
          medianCents: calculateMedianCents(cleaned),
          rawMedianCents,
          outliersRemoved,
          confidence,
          averageCents: Math.round(cleaned.reduce((acc, v) => acc + v, 0) / cleaned.length),
          lowCents: cleaned[0],
          highCents: cleaned[cleaned.length - 1],
        };

  return {
    query,
    platform,
    summary,
    liquidity: calculateLiquidityScore(sales),
    arbitrage: calculatePlatformArbitrage(sales),
    sales: sales.slice(0, 10),
    rateLimitRemaining,
  };
}
