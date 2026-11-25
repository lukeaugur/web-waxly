import { describe, expect, it, vi } from "vitest";
import {
  buildTheCardApiQuery,
  calculateMedianCents,
  calculatePlatformArbitrage,
  filterOutlierCents,
  lookupTheCardApiPricing,
  TheCardApiError,
} from "../thecardapi";

describe("thecardapi helper", () => {
  it("builds concise search queries from card fields", () => {
    expect(
      buildTheCardApiQuery({
        name: "Mike Trout",
        year: 2023,
        setName: "Topps",
        cardNumber: "27",
      })
    ).toBe("2023 Topps Mike Trout #27");

    expect(buildTheCardApiQuery({ name: "Black Lotus" })).toBe("Black Lotus");

    expect(
      buildTheCardApiQuery({
        name: "Victor Wembanyama",
        year: 2023,
        setName: "Panini Select",
        parallel: "Silver Prizm",
        cardNumber: "1",
        gradeCompany: "PSA",
        gradeValue: "10",
      })
    ).toBe("2023 Panini Select Victor Wembanyama Silver Prizm #1 PSA 10");
  });

  it("calculates median cents for odd and even arrays", () => {
    expect(calculateMedianCents([])).toBe(0);
    expect(calculateMedianCents([1000, 2000, 5000])).toBe(2000);
    expect(calculateMedianCents([1000, 2000, 3000, 5000])).toBe(2500);
  });

  it("parses sales response and computes integer-cent summary", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [
            { id: "1", title: "2023 Topps Trout", price: 12.5, currency: "USD", platform: "ebay" },
            { id: "2", title: "2023 Topps Trout", price: 15.0, currency: "USD", platform: "ebay" },
            { id: "3", title: "2023 Topps Trout", price: 20.0, currency: "USD", platform: "tcgplayer" },
          ],
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json", "x-ratelimit-remaining": "4997" },
        }
      )
    ) as unknown as typeof fetch;

    const result = await lookupTheCardApiPricing({
      apiKey: "tca_test_key",
      query: "2023 Topps Mike Trout",
      fetchFn: mockFetch,
    });

    const callInit = (mockFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as
      | RequestInit
      | undefined;
    expect((callInit?.headers as Record<string, string>)["x-market-api-key"]).toBe("tca_test_key");

    expect(result.summary.sampleCount).toBe(3);
    expect(result.summary.medianCents).toBe(1500);
    expect(result.summary.lowCents).toBe(1250);
    expect(result.summary.highCents).toBe(2000);
    expect(result.rateLimitRemaining).toBe(4997);
  });

  it("falls back to original_price and sale_date when price is null", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [
            {
              id: "1",
              title: "Ohtani",
              price: null,
              price_usd: null,
              original_price: 49.99,
              sale_date: "2026-11-16",
              currency: "USD",
              platform: "eBay",
            },
          ],
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const result = await lookupTheCardApiPricing({
      apiKey: "tca_test_key",
      query: "Shohei Ohtani",
      fetchFn: mockFetch,
    });

    expect(result.summary.medianCents).toBe(4999);
    expect(result.sales[0]?.soldAt).toBe("2026-11-16");
  });

  it("throws TheCardApiError on 401 unauthorized", async () => {
    const mockFetch = vi.fn(
      async () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 })
    ) as unknown as typeof fetch;

    await expect(
      lookupTheCardApiPricing({
        apiKey: "bad_key",
        query: "Shohei Ohtani",
        fetchFn: mockFetch,
      })
    ).rejects.toBeInstanceOf(TheCardApiError);
  });

  it("filters IQR outlier comps and classifies comp confidence", () => {
    const { cleaned, outliersRemoved, confidence } = filterOutlierCents([
      9500, 9800, 10000, 10200, 10500, 90000,
    ]);
    expect(outliersRemoved).toBe(1);
    expect(cleaned).toEqual([9500, 9800, 10000, 10200, 10500]);
    expect(confidence).toBe("tight");
  });

  it("computes eBay vs TCGplayer platform arbitrage", () => {
    const arb = calculatePlatformArbitrage([
      { platform: "ebay", currency: "USD", priceCents: 12000 },
      { platform: "tcgplayer", currency: "USD", priceCents: 9500 },
    ]);

    expect(arb).not.toBeNull();
    expect(arb!.recommendedPlatform).toBe("ebay");
    expect(arb!.ebayNetCents).toBeGreaterThan(arb!.tcgplayerNetCents);
    expect(arb!.advantagePercent).toBeGreaterThan(20);
  });

  it("supports custom pricing sidecar endpointUrl without an API key", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sales: [
            { id: "1", title: "Ohtani", price_cents: 2500, platform: "ebay" },
            { id: "2", title: "Ohtani", price_cents: 2900, platform: "ebay" },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await lookupTheCardApiPricing({
      apiKey: "",
      query: "Shohei Ohtani",
      endpointUrl: "http://waxly-pricer:4000/v1/market/sales",
      fetchFn: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://waxly-pricer:4000/v1/market/sales?q=Shohei+Ohtani&limit=15",
      expect.objectContaining({
        headers: { Accept: "application/json" },
      })
    );
    expect(res.summary.medianCents).toBe(2700);
  });
});
