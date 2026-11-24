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
 * Official eBay Browse API adapter (requires EBAY_CLIENT_ID & EBAY_CLIENT_SECRET).
 * Filters out breaks, sealed wax, and lot listings.
 */
export async function fetchEbayComps(options: {
  query: string;
  limit: number;
  clientId: string;
  clientSecret: string;
  fetchFn?: typeof fetch;
}): Promise<PricerSaleRecord[]> {
  const doFetch = options.fetchFn ?? fetch;
  const token = await getEbayAccessToken(options.clientId, options.clientSecret, doFetch);
  const url = new URL("https://api.ebay.com/buy/browse/v1/item_summary/search");
  url.searchParams.set("q", options.query);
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
    });
    if (out.length >= options.limit) break;
  }

  return out;
}
