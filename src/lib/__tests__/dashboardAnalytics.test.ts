import { describe, expect, it } from "vitest";
import { buildMonthlyCashFlow, buildPriceTierBreakdown } from "../dashboardAnalytics";

describe("dashboardAnalytics", () => {
  it("computes trailing monthly spent vs sold cash flow and YTD totals", () => {
    const now = Date.parse("2026-12-15T12:00:00Z");
    const cards = [
      { quantity: 2, costBasisCents: 5000, createdAt: Date.parse("2026-11-10T12:00:00Z") },
      { quantity: 1, costBasisCents: 3000, createdAt: Date.parse("2026-12-01T12:00:00Z") },
      { quantity: 1, costBasisCents: 9900, createdAt: Date.parse("2025-06-01T12:00:00Z") },
    ];
    const sales = [
      {
        quantity: 1,
        salePriceCents: 8000,
        feesCents: 700,
        shippingCents: 300,
        soldAt: Date.parse("2026-12-05T12:00:00Z"),
      },
    ];

    const summary = buildMonthlyCashFlow(cards, sales, 12, now);
    expect(summary.months).toHaveLength(12);
    expect(summary.months[10]).toMatchObject({ key: "2026-11", spentCents: 10000, soldCents: 0, netCents: -10000 });
    expect(summary.months[11]).toMatchObject({ key: "2026-12", spentCents: 3000, soldCents: 7000, netCents: 4000 });
    expect(summary.ytdSpentCents).toBe(13000);
    expect(summary.ytdSoldCents).toBe(7000);
    expect(summary.ytdNetCents).toBe(-6000);
  });

  it("buckets cards by individual card price tier and calculates share percentages", () => {
    const buckets = buildPriceTierBreakdown([
      { quantity: 4, marketValueCents: 500 }, // $20 total in $0-$10 tier
      { quantity: 1, marketValueCents: 8000 }, // $80 total in $50-$100 tier
      { quantity: 1, marketValueCents: 60000 }, // $600 total in $500+ tier
    ]);

    expect(buckets.find((b) => b.id === "budget")).toMatchObject({
      cardCount: 1,
      totalQuantity: 4,
      totalValueCents: 2000,
    });
    expect(buckets.find((b) => b.id === "mid")).toMatchObject({
      cardCount: 1,
      totalValueCents: 8000,
    });
    expect(buckets.find((b) => b.id === "grail")).toMatchObject({
      cardCount: 1,
      totalValueCents: 60000,
      sharePercent: 86,
    });
  });
});
