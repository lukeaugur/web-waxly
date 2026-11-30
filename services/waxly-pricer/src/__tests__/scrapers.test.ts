import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchSetChecklistFromUrl,
  parseChecklistHtml,
  parseSportsCardsProSetsHtml,
} from "../adapters/webChecklists.js";
import { fetchSportsCardsProComps, parseSportsCardsProSearchHtml } from "../adapters/webComps.js";
import { openPricerDb } from "../db.js";
import { lookupMarketSales } from "../pricer.js";

const SAMPLE_SCP_SEARCH_HTML = `
<html>
  <body>
    <table id="games_table">
      <tbody>
        <tr data-product="101">
          <td class="title"><a href="/game/2024-topps-chrome/shohei-ohtani-1">Shohei Ohtani #1</a></td>
          <td class="console"><a href="/console/2024-topps-chrome">2024 Topps Chrome</a></td>
          <td class="used_price">$24.50</td>
        </tr>
        <tr data-product="102">
          <td class="title"><a href="/game/2024-topps-chrome/blaster-box">Blaster Box</a></td>
          <td class="console">2024 Topps Chrome</td>
          <td class="used_price">$35.00</td>
        </tr>
      </tbody>
    </table>
  </body>
</html>
`;

const SAMPLE_CHECKLIST_HTML = `
<html>
  <head><title>2024 Topps Chrome Baseball Checklist | Example</title></head>
  <body>
    <h1>2024 Topps Chrome Baseball</h1>
    <table>
      <tr><th>#</th><th>Player</th><th>Notes</th><th>Price</th></tr>
      <tr><td>#1</td><td>Shohei Ohtani</td><td>Base</td><td>$24.50</td></tr>
      <tr><td>#150</td><td>Paul Skenes</td><td>Rookie Card</td><td>$45.00</td></tr>
    </table>
  </body>
</html>
`;

describe("waxly-pricer web scrapers", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
    vi.restoreAllMocks();
  });

  it("parses SportsCardsPro search HTML and filters sealed box noise", () => {
    const items = parseSportsCardsProSearchHtml(SAMPLE_SCP_SEARCH_HTML, 10);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("2024 Topps Chrome Shohei Ohtani #1");
    expect(items[0].price_cents).toBe(2450);
    expect(items[0].platform).toBe("sportscardspro");
    expect(items[0].listing_url).toBe(
      "https://www.sportscardspro.com/game/2024-topps-chrome/shohei-ohtani-1"
    );
  });

  it("returns empty gracefully when upstream returns 403 or CAPTCHA gate", async () => {
    const blockedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("verify you are human", { status: 403 }));

    const items = await fetchSportsCardsProComps("Shohei Ohtani", 5, {
      fetchFn: blockedFetch,
      skipRateLimit: true,
    });
    expect(items).toEqual([]);
  });

  it("resolves lookupMarketSales via sportscardspro-web scraper", async () => {
    const db = openPricerDb(":memory:");
    handles.push(db);

    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(SAMPLE_SCP_SEARCH_HTML, { status: 200 }));

    const res = await lookupMarketSales(
      db,
      { query: "2024 Topps Chrome Shohei Ohtani", platform: "all", limit: 5 },
      { cacheTtlMs: 60_000, skipRateLimit: true, fetchFn: mockFetch }
    );

    expect(res.source).toBe("sportscardspro-web");
    expect(res.sales).toHaveLength(1);
    expect(res.sales[0].price_cents).toBe(2450);
  });

  it("scrapes checklist HTML tables and caches results in SQLite", async () => {
    const db = openPricerDb(":memory:");
    handles.push(db);

    const parsed = parseChecklistHtml(SAMPLE_CHECKLIST_HTML);
    expect(parsed.setName).toBe("2024 Topps Chrome Baseball");
    expect(parsed.cards).toEqual([
      { number: "1", name: "Shohei Ohtani", rarity: "Base", estimatedCents: 2450 },
      { number: "150", name: "Paul Skenes", rarity: "Rookie Card", estimatedCents: 4500 },
    ]);

    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(SAMPLE_CHECKLIST_HTML, { status: 200 }));

    const first = await fetchSetChecklistFromUrl(
      db,
      "https://www.sportscardspro.com/2024-topps-chrome",
      { fetchFn: mockFetch, skipRateLimit: true }
    );
    expect(first.cached).toBe(false);
    expect(first.cards).toHaveLength(2);

    const second = await fetchSetChecklistFromUrl(
      db,
      "https://www.sportscardspro.com/2024-topps-chrome",
      { fetchFn: mockFetch, skipRateLimit: true }
    );
    expect(second.cached).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("extracts unique set checklist URLs from SportsCardsPro search HTML", () => {
    const sets = parseSportsCardsProSetsHtml(SAMPLE_SCP_SEARCH_HTML, 10);
    expect(sets).toEqual([
      {
        name: "2024 Topps Chrome",
        url: "https://www.sportscardspro.com/console/2024-topps-chrome",
        source: "sportscardspro",
      },
    ]);
  });

  it("rejects non-HTTPS, internal/disallowed hosts, credentials, and path traversal in checklist URLs", async () => {
    const db = openPricerDb(":memory:");
    handles.push(db);
    const mockFetch = vi.fn<typeof fetch>();

    await expect(
      fetchSetChecklistFromUrl(db, "http://www.sportscardspro.com/console/test", {
        fetchFn: mockFetch,
        skipRateLimit: true,
      })
    ).rejects.toThrow("https:");

    await expect(
      fetchSetChecklistFromUrl(db, "https://127.0.0.1/admin", {
        fetchFn: mockFetch,
        skipRateLimit: true,
      })
    ).rejects.toThrow("Disallowed checklist host");

    await expect(
      fetchSetChecklistFromUrl(db, "https://user:pass@www.sportscardspro.com/console/test", {
        fetchFn: mockFetch,
        skipRateLimit: true,
      })
    ).rejects.toThrow("credentials");

    await expect(
      fetchSetChecklistFromUrl(db, "https://www.sportscardspro.com/console/../secret", {
        fetchFn: mockFetch,
        skipRateLimit: true,
      })
    ).rejects.toThrow("Invalid checklist path");

    expect(mockFetch).not.toHaveBeenCalled();

    mockFetch.mockResolvedValueOnce(new Response(SAMPLE_CHECKLIST_HTML, { status: 200 }));
    await fetchSetChecklistFromUrl(db, "https://www.sportscardspro.com/console/2024-topps-chrome", {
      fetchFn: mockFetch,
      skipRateLimit: true,
    });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://www.sportscardspro.com/console/2024-topps-chrome",
      expect.objectContaining({ redirect: "error" })
    );
  });
});
