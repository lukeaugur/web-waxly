import { afterEach, describe, expect, it, vi } from "vitest";
import { importPriceCsv } from "../adapters/csvImport.js";
import { openPricerDb } from "../db.js";
import { lookupMarketSales } from "../pricer.js";
import { isNoiseListing, parseCardQuery } from "../queryParser.js";

describe("waxly-pricer", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
    vi.restoreAllMocks();
  });

  it("parses card query metadata and filters sealed/lot noise listings", () => {
    const parsed = parseCardQuery("2024 Topps Chrome Shohei Ohtani #1 PSA 10");
    expect(parsed.year).toBe("2024");
    expect(parsed.cardNumber).toBe("1");
    expect(parsed.grade).toBe("PSA 10");

    expect(isNoiseListing("2024 Topps Chrome Blaster Box Sealed")).toBe(true);
    expect(isNoiseListing("2024 Topps Chrome Shohei Ohtani #1 Base")).toBe(false);
  });

  it("imports CSV price sheets, queries local comps, and serves subsequent hits from SQLite cache", async () => {
    const db = openPricerDb(":memory:");
    handles.push(db);

    const csv = [
      "set,title,number,price,platform,grade",
      "2024 Topps Chrome,Shohei Ohtani,1,$24.50,ebay,Raw",
      "2024 Topps Chrome,Paul Skenes,150,45.00,ebay,PSA 10",
    ].join("\n");

    const imported = importPriceCsv(db, csv, "sports.csv");
    expect(imported.imported).toBe(2);

    const first = await lookupMarketSales(
      db,
      { query: "2024 Topps Chrome Shohei Ohtani #1", platform: "ebay", limit: 5 },
      { cacheTtlMs: 60_000 }
    );
    expect(first.cached).toBe(false);
    expect(first.source).toBe("csv-index");
    expect(first.sales).toHaveLength(1);
    expect(first.sales[0].price_cents).toBe(2450);

    const second = await lookupMarketSales(
      db,
      { query: "2024 Topps Chrome Shohei Ohtani #1", platform: "ebay", limit: 5 },
      { cacheTtlMs: 60_000 }
    );
    expect(second.cached).toBe(true);
    expect(second.sales[0].price_cents).toBe(2450);
  });

  it("falls back to Scryfall for MTG queries when no CSV or eBay key is present", async () => {
    const db = openPricerDb(":memory:");
    handles.push(db);

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            {
              id: "scry-1",
              name: "Sol Ring",
              set_name: "Commander Masters",
              collector_number: "410",
              prices: { usd: "1.95" },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await lookupMarketSales(
      db,
      { query: "Sol Ring", platform: "all", limit: 5 },
      { cacheTtlMs: 60_000, enableWebScraper: false, fetchFn: mockFetch }
    );

    expect(res.source).toBe("scryfall");
    expect(res.sales[0].price_cents).toBe(195);
    expect(res.sales[0].platform).toBe("tcgplayer");
  });
});
