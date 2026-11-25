import { describe, expect, it, vi } from "vitest";
import { fetchEbayComps, isEbaySandbox, testEbayConnection } from "../adapters/ebay.js";

describe("eBay modern REST adapter", () => {
  it("queries Browse API with trading-card category_ids and returns image_url", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "tok_abc", expires_in: 7200 }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            itemSummaries: [
              {
                itemId: "v1|123|0",
                title: "2023 Panini Select Victor Wembanyama #1",
                price: { value: "29.99", currency: "USD" },
                itemWebUrl: "https://www.ebay.com/itm/123",
                condition: "Ungraded",
                image: { imageUrl: "https://i.ebayimg.com/images/g/abc/s-l500.jpg" },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const results = await fetchEbayComps({
      query: "2023 Panini Select Victor Wembanyama #1",
      limit: 5,
      clientId: "cid",
      clientSecret: "csec",
      fetchFn: mockFetch,
    });

    expect(results).toHaveLength(1);
    expect(results[0].price_cents).toBe(2999);
    expect(results[0].image_url).toBe("https://i.ebayimg.com/images/g/abc/s-l500.jpg");
    expect(mockFetch.mock.calls[1][0]).toContain("category_ids=212%2C183454");
  });

  it("uses Marketplace Insights sold endpoint when useMarketplaceInsights is enabled", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          itemSales: [
            {
              itemId: "v1|456|0",
              title: "2024 Topps Chrome Paul Skenes #150",
              lastSoldPrice: { value: "42.00", currency: "USD" },
              lastSoldDate: "2026-11-20T00:00:00Z",
              itemWebUrl: "https://www.ebay.com/itm/456",
              image: { imageUrl: "https://i.ebayimg.com/images/g/def/s-l500.jpg" },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const results = await fetchEbayComps({
      query: "2024 Topps Chrome Paul Skenes #150",
      limit: 5,
      clientId: "cid",
      clientSecret: "csec",
      useMarketplaceInsights: true,
      fetchFn: mockFetch,
    });

    expect(results).toHaveLength(1);
    expect(results[0].price_cents).toBe(4200);
    expect(results[0].image_url).toBe("https://i.ebayimg.com/images/g/def/s-l500.jpg");
    expect(mockFetch.mock.calls[0][0]).toContain("marketplace_insights");
  });

  it("routes -SBX- client IDs to api.sandbox.ebay.com and verifies testEbayConnection", async () => {
    expect(isEbaySandbox("App-SBX-123")).toBe(true);
    expect(isEbaySandbox("App-PRD-123")).toBe(false);
    expect(isEbaySandbox("App-PRD-123", true)).toBe(true);

    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "sbx_tok", expires_in: 7200 }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ itemSummaries: [{ itemId: "1" }] }), { status: 200 })
      );

    const res = await testEbayConnection({
      clientId: "App-SBX-123",
      clientSecret: "SBX-secret",
      fetchFn: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.environment).toBe("sandbox");
    expect(res.itemCount).toBe(1);
    expect(mockFetch.mock.calls[0][0]).toContain("https://api.sandbox.ebay.com/identity/v1/oauth2/token");
    expect(mockFetch.mock.calls[1][0]).toContain("https://api.sandbox.ebay.com/buy/browse/v1/item_summary/search");
  });
});
