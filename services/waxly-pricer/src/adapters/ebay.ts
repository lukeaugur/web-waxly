import { isNoiseListing } from "../queryParser.js";
import type { PricerSaleRecord } from "../types.js";

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/** Detects whether to target eBay Sandbox (`api.sandbox.ebay.com`) vs Production (`api.ebay.com`). */
export function isEbaySandbox(clientId: string, sandboxOverride?: boolean): boolean {
  if (typeof sandboxOverride === "boolean") return sandboxOverride;
  return clientId.includes("-SBX-");
}

function getEbayBaseUrl(sandbox: boolean): string {
  return sandbox ? "https://api.sandbox.ebay.com" : "https://api.ebay.com";
}

const EBAY_TIMEOUT_MS = 8_000;

export async function getEbayAccessToken(
  clientId: string,
  clientSecret: string,
  fetchFn: typeof fetch,
  sandboxOverride?: boolean
): Promise<string> {
  const sandbox = isEbaySandbox(clientId, sandboxOverride);
  const cacheKey = `${sandbox ? "sbx" : "prod"}:${clientId}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt - 60_000) {
    return cached.token;
  }

  const baseUrl = getEbayBaseUrl(sandbox);
  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetchFn(`${baseUrl}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${creds}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    signal: AbortSignal.timeout(EBAY_TIMEOUT_MS),
    body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
  });

  if (!res.ok) {
    throw new Error(`eBay OAuth failed (${res.status})`);
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  tokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 7200) * 1000,
  });
  return data.access_token;
}

/** Verifies eBay OAuth + Browse API connectivity for the configured environment (Sandbox or Production). */
export async function testEbayConnection(options: {
  clientId: string;
  clientSecret: string;
  sandbox?: boolean;
  query?: string;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; environment: "sandbox" | "production"; itemCount: number; message: string }> {
  const doFetch = options.fetchFn ?? fetch;
  const sandbox = isEbaySandbox(options.clientId, options.sandbox);
  const environment = sandbox ? "sandbox" : "production";
  const token = await getEbayAccessToken(options.clientId, options.clientSecret, doFetch, sandbox);

  const url = new URL(`${getEbayBaseUrl(sandbox)}/buy/browse/v1/item_summary/search`);
  url.searchParams.set("q", options.query?.trim() || "Charizard");
  url.searchParams.set("limit", "3");

  const res = await doFetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(EBAY_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`eBay Browse API failed (${res.status})`);
  }
  const data = (await res.json()) as { itemSummaries?: unknown[] };
  const itemCount = Array.isArray(data.itemSummaries) ? data.itemSummaries.length : 0;
  return {
    ok: true,
    environment,
    itemCount,
    message: `Connected to eBay ${environment} Browse API (${itemCount} sample item(s) returned).`,
  };
}

/**
 * Official eBay Browse API + optional Marketplace Insights adapter
 * (requires EBAY_CLIENT_ID & EBAY_CLIENT_SECRET).
 * Filters out breaks, sealed wax, and lot listings.
 */
export async function fetchEbayComps(options: {
  query: string;
  limit: number;
  clientId: string;
  clientSecret: string;
  categoryIds?: string;
  useMarketplaceInsights?: boolean;
  sandbox?: boolean;
  fetchFn?: typeof fetch;
}): Promise<PricerSaleRecord[]> {
  const doFetch = options.fetchFn ?? fetch;
  const sandbox = isEbaySandbox(options.clientId, options.sandbox);
  const baseUrl = getEbayBaseUrl(sandbox);
  const token = await getEbayAccessToken(options.clientId, options.clientSecret, doFetch, sandbox);
  const categoryIds = options.categoryIds?.trim() || "212,183454";

  // Try Marketplace Insights (actual sold comps) first if explicitly enabled
  if (options.useMarketplaceInsights) {
    try {
      const insightsUrl = new URL(
        `${baseUrl}/buy/marketplace_insights/v1_beta/item_sales/search`
      );
      insightsUrl.searchParams.set("q", options.query);
      insightsUrl.searchParams.set("category_ids", categoryIds);
      insightsUrl.searchParams.set("limit", String(Math.min(options.limit * 2, 50)));

      const insRes = await doFetch(insightsUrl.toString(), {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(EBAY_TIMEOUT_MS),
      });
      if (insRes.ok) {
        const insData = (await insRes.json()) as {
          itemSales?: Array<{
            itemId?: string;
            title?: string;
            lastSoldPrice?: { value?: string; currency?: string };
            lastSoldDate?: string;
            itemWebUrl?: string;
            condition?: string;
            image?: { imageUrl?: string };
          }>;
        };
        const soldOut: PricerSaleRecord[] = [];
        for (const item of insData.itemSales ?? []) {
          if (!item.title || isNoiseListing(item.title)) continue;
          const val = Number(item.lastSoldPrice?.value ?? 0);
          if (!Number.isFinite(val) || val <= 0) continue;
          soldOut.push({
            id: item.itemId ?? `ebay-sold-${soldOut.length}`,
            title: item.title,
            price_cents: Math.round(val * 100),
            currency: (item.lastSoldPrice?.currency ?? "USD").toUpperCase(),
            sold_at: item.lastSoldDate ?? new Date().toISOString(),
            platform: "ebay",
            grade: item.condition ?? null,
            listing_url: item.itemWebUrl ?? null,
            image_url: item.image?.imageUrl ?? null,
          });
          if (soldOut.length >= options.limit) break;
        }
        if (soldOut.length > 0) return soldOut;
      }
    } catch {
      // Fall back to Browse API
    }
  }

  const url = new URL(`${baseUrl}/buy/browse/v1/item_summary/search`);
  url.searchParams.set("q", options.query);
  url.searchParams.set("category_ids", categoryIds);
  url.searchParams.set("limit", String(Math.min(options.limit * 2, 50)));

  const res = await doFetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(EBAY_TIMEOUT_MS),
  });

  if (!res.ok) return [];
  const data = (await res.json()) as {
    itemSummaries?: Array<{
      itemId?: string;
      title?: string;
      price?: { value?: string; currency?: string };
      itemWebUrl?: string;
      condition?: string;
      itemCreationDate?: string;
      image?: { imageUrl?: string };
    }>;
  };

  const out: PricerSaleRecord[] = [];
  for (const item of data.itemSummaries ?? []) {
    if (!item.title || isNoiseListing(item.title)) continue;
    const val = Number(item.price?.value ?? 0);
    if (!Number.isFinite(val) || val <= 0) continue;

    out.push({
      id: item.itemId ?? `ebay-${out.length}`,
      title: item.title,
      price_cents: Math.round(val * 100),
      currency: (item.price?.currency ?? "USD").toUpperCase(),
      sold_at: item.itemCreationDate ?? new Date().toISOString(),
      platform: "ebay",
      grade: item.condition ?? null,
      listing_url: item.itemWebUrl ?? null,
      image_url: item.image?.imageUrl ?? null,
    });
    if (out.length >= options.limit) break;
  }

  return out;
}
