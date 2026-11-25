import { describe, expect, it } from "vitest";
import { filterSalesByGrade, isNoiseListing, parseCardQuery } from "../queryParser.js";

describe("queryParser", () => {
  it("extracts card number, grade company/value, and normalizes query", () => {
    const parsed = parseCardQuery("2023 Panini Prizm Victor Wembanyama #136 PSA 10");
    expect(parsed.year).toBe("2023");
    expect(parsed.cardNumber).toBe("136");
    expect(parsed.grade).toBe("PSA 10");
    expect(parsed.normalized).toContain("victor wembanyama");
  });

  it("filters noise listings and buckets sales by grade", () => {
    expect(isNoiseListing("2024 Topps Chrome Hobby Box Sealed")).toBe(true);
    expect(isNoiseListing("2024 Topps Chrome Paul Skenes #150")).toBe(false);

    const filtered = filterSalesByGrade(
      [
        {
          id: "1",
          title: "Card PSA 10",
          price_cents: 10000,
          currency: "USD",
          sold_at: "2026-11-01T00:00:00Z",
          platform: "ebay",
          grade: "PSA 10",
          listing_url: null,
        },
        {
          id: "2",
          title: "Card Raw",
          price_cents: 2000,
          currency: "USD",
          sold_at: "2026-11-01T00:00:00Z",
          platform: "ebay",
          grade: "Raw",
          listing_url: null,
        },
      ],
      "PSA",
      "10"
    );
    expect(filtered.map((s) => s.id)).toEqual(["1"]);
  });
});
