import * as cheerio from "cheerio";
import { isNoiseListing } from "../queryParser.js";
import { waitForHostSlot } from "../rateLimit.js";
import type { PricerSaleRecord } from "../types.js";

const SCRAPER_HEADERS = {
  "User-Agent": "WaxlyPricer/0.1 (self-hosted collector pricing sidecar)",
  Accept: "text/html,application/xhtml+xml",
};

function parseUsdToCents(raw: string): number {
  const m = raw.replace(/,/g, "").match(/\$?\s*(\d+(?:\.\d{1,2})?)/);
  if (!m) return 0;
  const num = Number(m[1]);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : 0;
}

function looksBlocked(status: number, html: string): boolean {
  if (status === 403 || status === 429) return true;
  const lower = html.toLowerCase();
  return (
    lower.includes("cf-browser-verification") ||
    lower.includes("g-recaptcha") ||
    lower.includes("hcaptcha") ||
    lower.includes("verify you are human")
  );
}

/** Parses SportsCardsPro / PriceCharting search HTML rows into PricerSaleRecord items. */
export function parseSportsCardsProSearchHtml(
  html: string,
  limit = 15,
  baseUrl = "https://www.sportscardspro.com"
): PricerSaleRecord[] {
  const $ = cheerio.load(html);
  const out: PricerSaleRecord[] = [];
  const nowIso = new Date().toISOString();

  $("table#games_table tbody tr, table.hoverable-rows tbody tr, tr[data-product]").each(
    (_idx, row) => {
      if (out.length >= limit) return false;
      const $row = $(row);
      const linkEl = $row.find("td.title a, a.title, td:first-child a").first();
      const rawTitle = linkEl.text().replace(/\s+/g, " ").trim();
      if (!rawTitle || isNoiseListing(rawTitle)) return;

      const setText = $row.find("td.console, .console").first().text().replace(/\s+/g, " ").trim();
      const fullTitle = setText ? `${setText} ${rawTitle}` : rawTitle;

      const priceText = $row
        .find("td.used_price, td.price, span.js-price")
        .first()
        .text()
        .trim();
      const priceCents = parseUsdToCents(priceText);
      if (priceCents <= 0) return;

      const href = linkEl.attr("href");
      const listingUrl = href
        ? href.startsWith("http")
          ? href
          : `${baseUrl}${href.startsWith("/") ? "" : "/"}${href}`
        : null;

      out.push({
        id: `scp-${$row.attr("data-product") || out.length}`,
        title: fullTitle,
        price_cents: priceCents,
        currency: "USD",
        sold_at: nowIso,
        platform: "sportscardspro",
        grade: "Raw",
        listing_url: listingUrl,
      });
    }
  );

  return out;
}

/** Polite HTML comp scraper against SportsCardsPro public search. */
export async function fetchSportsCardsProComps(
  query: string,
  limit: number,
  options?: { fetchFn?: typeof fetch; skipRateLimit?: boolean }
): Promise<PricerSaleRecord[]> {
  const url = `https://www.sportscardspro.com/search-products?q=${encodeURIComponent(
    query
  )}&type=prices`;

  if (!options?.skipRateLimit) {
    await waitForHostSlot(url);
  }

  const doFetch = options?.fetchFn ?? fetch;
  const res = await doFetch(url, {
    headers: SCRAPER_HEADERS,
    signal: AbortSignal.timeout(8000),
  });
  const html = await res.text();
  if (!res.ok || looksBlocked(res.status, html)) {
    return [];
  }

  return parseSportsCardsProSearchHtml(html, limit);
}
