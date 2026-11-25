import crypto from "node:crypto";
import type Database from "better-sqlite3";
import { queryCsvPriceIndex } from "./adapters/csvImport.js";
import { fetchEbayComps } from "./adapters/ebay.js";
import { fetchScryfallComps } from "./adapters/scryfall.js";
import { fetchTcgCsvComps } from "./adapters/tcgcsv.js";
import { fetchSportsCardsProComps } from "./adapters/webComps.js";
import { filterSalesByGrade, parseCardQuery } from "./queryParser.js";
import type { PricerSaleRecord, PricerSalesResponse } from "./types.js";

export interface PricerConfig {
  cacheTtlMs: number;
  ebayClientId?: string;
  ebayClientSecret?: string;
  ebayCategoryIds?: string;
  ebayInsightsEnabled?: boolean;
  ebaySandbox?: boolean;
  enableWebScraper?: boolean;
  enableTcgCsv?: boolean;
  skipRateLimit?: boolean;
  fetchFn?: typeof fetch;
}

/**
 * Resolves market comps for Waxly using a layered pipeline:
 * 1) SQLite TTL cache
 * 2) Local CSV price index (SportsCardsPro / PriceCharting / custom)
 * 3) Official eBay Browse API (when EBAY_CLIENT_ID/SECRET configured)
 * 4) Scryfall fallback (for MTG / non-ebay queries)
 */
export async function lookupMarketSales(
  db: Database.Database,
  options: {
    query: string;
    platform?: string;
    limit?: number;
  },
  config: PricerConfig
): Promise<PricerSalesResponse> {
  const parsed = parseCardQuery(options.query);
  const platform = (options.platform || "all").toLowerCase();
  const limit = Math.min(Math.max(options.limit ?? 15, 1), 50);
  const cacheKey = `${platform}::${parsed.normalized}`;
  const now = Date.now();

  const cachedRow = db
    .prepare(`SELECT source, payload_json, fetched_at FROM comp_cache WHERE cache_key = ?`)
    .get(cacheKey) as { source: string; payload_json: string; fetched_at: number } | undefined;

  if (cachedRow && now - cachedRow.fetched_at < config.cacheTtlMs) {
    const cachedSales = JSON.parse(cachedRow.payload_json) as PricerSaleRecord[];
    return {
      query: parsed.raw,
      cached: true,
      source: cachedRow.source,
      sales: cachedSales.slice(0, limit),
    };
  }

  let sales: PricerSaleRecord[] = [];
  let source = "none";

  // 1. Local CSV price index
  const csvSales = queryCsvPriceIndex(db, parsed.raw, platform, limit);
  if (csvSales.length > 0) {
    sales = csvSales;
    source = "csv-index";
  }

  // 2. Official eBay Browse API
  if (
    sales.length === 0 &&
    (platform === "all" || platform === "ebay") &&
    config.ebayClientId &&
    config.ebayClientSecret
  ) {
    try {
      const ebaySales = await fetchEbayComps({
        query: parsed.raw,
        limit,
        clientId: config.ebayClientId,
        clientSecret: config.ebayClientSecret,
        categoryIds: config.ebayCategoryIds,
        useMarketplaceInsights: config.ebayInsightsEnabled,
        sandbox: config.ebaySandbox,
        fetchFn: config.fetchFn,
      });
      if (ebaySales.length > 0) {
        sales = ebaySales;
        source = "ebay-api";
      }
    } catch {
      // Fall through to next adapter
    }
  }

  // 3. Polite SportsCardsPro web scraper (for sports & general cards when enabled)
  if (
    sales.length === 0 &&
    config.enableWebScraper !== false &&
    (platform === "all" || platform === "sportscardspro" || platform === "ebay")
  ) {
    try {
      const webSales = await fetchSportsCardsProComps(parsed.raw, limit, {
        fetchFn: config.fetchFn,
        skipRateLimit: config.skipRateLimit,
      });
      if (webSales.length > 0) {
        sales = webSales;
        source = "sportscardspro-web";
      }
    } catch {
      // Fall through to Scryfall
    }
  }

  // 4. Free TCGCSV mirror (Pokemon & MTG TCGplayer prices)
  if (
    sales.length === 0 &&
    config.enableTcgCsv !== false &&
    (platform === "all" || platform === "tcgplayer")
  ) {
    try {
      const tcgSales = await fetchTcgCsvComps(db, parsed.raw, limit, config.fetchFn);
      if (tcgSales.length > 0) {
        sales = tcgSales;
        source = "tcgcsv";
      }
    } catch {
      // Fall through to Scryfall
    }
  }

  // 5. Scryfall fallback for MTG / TCG queries
  if (sales.length === 0 && (platform === "all" || platform === "tcgplayer")) {
    try {
      const scrySales = await fetchScryfallComps(parsed.raw, limit, config.fetchFn);
      if (scrySales.length > 0) {
        sales = scrySales;
        source = "scryfall";
      }
    } catch {
      // Return empty sales gracefully
    }
  }

  if (sales.length > 0) {
    sales = filterSalesByGrade(sales, parsed.grade);
    const recordTx = db.transaction(() => {
      db.prepare(
        `INSERT OR REPLACE INTO comp_cache (cache_key, query, platform, source, payload_json, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(cacheKey, parsed.raw, platform, source, JSON.stringify(sales), now);

      const insertObs = db.prepare(
        `INSERT INTO price_observations
           (id, query_normalized, title, price_cents, platform, grade, source, observed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of sales) {
        insertObs.run(
          crypto.randomUUID(),
          parsed.normalized,
          s.title,
          s.price_cents,
          s.platform,
          s.grade,
          source,
          now
        );
      }
    });
    recordTx();
  }

  return {
    query: parsed.raw,
    cached: false,
    source,
    sales: sales.slice(0, limit),
  };
}
