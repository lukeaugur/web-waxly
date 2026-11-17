import { describe, expect, it, vi } from "vitest";
import {
  buildTheCardApiQuery,
  calculateMedianCents,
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

    expect(result.summary.sampleCount).toBe(3);
    expect(result.summary.medianCents).toBe(1500);
    expect(result.summary.lowCents).toBe(1250);
    expect(result.summary.highCents).toBe(2000);
    expect(result.rateLimitRemaining).toBe(4997);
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
});
