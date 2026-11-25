import { isNoiseListing } from "../queryParser.js";
import type { PricerSaleRecord } from "../types.js";

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getEbayAccessToken(
  clientId: string,
  clientSecret: string,
  fetchFn: typeof fetch
): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.token;
  }

  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetchFn("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${creds}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
  });

  if (!res.ok) {
    throw new Error(`eBay OAuth failed (${res.status})`);
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 7200) * 1000,
  };
  return data.access_token;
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
  fetchFn?: typeof fetch;
}): Promise<PricerSaleRecord[]> {
  const doFetch = options.fetchFn ?? fetch;
  const token = await getEbayAccessToken(options.clientId, options.clientSecret, doFetch);
  const categoryIds = options.categoryIds?.trim() || "212,183454";

  // Try Marketplace Insights (actual sold comps) first if explicitly enabled
  if (options.useMarketplaceInsights) {
    try {
      const insightsUrl = new URL(
        "https://api.ebay.com/buy/marketplace_insights/v1_beta/item_sales/search"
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

  const url = new URL("https://api.ebay.com/buy/browse/v1/item_summary/search");
  url.searchParams.set("q", options.query);
  url.searchParams.set("category_ids", categoryIds);
  url.searchParams.set("limit", String(Math.min(options.limit * 2, 50)));

  const res = await doFetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
      Accept: "application/json",
    },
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
