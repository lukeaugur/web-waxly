import { describe, expect, it } from "vitest";
import {
  calculatePortfolioSummary,
  formatCents,
  parseDollarsToCents,
  tryParseDollarsToCents,
} from "../portfolio";

describe("parseDollarsToCents", () => {
  it("parses formatted dollar strings and numbers to integer cents", () => {
    expect(parseDollarsToCents("$12.50")).toBe(1250);
    expect(parseDollarsToCents("1,250.99")).toBe(125099);
    expect(parseDollarsToCents("45")).toBe(4500);
    expect(parseDollarsToCents("")).toBe(0);
    expect(parseDollarsToCents(19.99)).toBe(1999);
  });

  it("throws on invalid or negative dollar amounts", () => {
    expect(() => parseDollarsToCents("-5.00")).toThrow();
    expect(() => parseDollarsToCents("abc")).toThrow();
  });
});

describe("tryParseDollarsToCents", () => {
  it("parses valid and trailing-decimal inputs safely without throwing", () => {
    expect(tryParseDollarsToCents("")).toBe(0);
    expect(tryParseDollarsToCents("12.")).toBe(1200);
    expect(tryParseDollarsToCents("$12.5")).toBe(1250);
    expect(tryParseDollarsToCents("1,250.99")).toBe(125099);
    expect(tryParseDollarsToCents(".")).toBeNull();
    expect(tryParseDollarsToCents("-5.00")).toBeNull();
    expect(tryParseDollarsToCents("abc")).toBeNull();
    expect(tryParseDollarsToCents("12.345")).toBeNull();
  });
});

describe("formatCents", () => {
  it("formats positive, zero, and negative cents", () => {
    expect(formatCents(0)).toBe("$0.00");
    expect(formatCents(1250)).toBe("$12.50");
    expect(formatCents(-450)).toBe("-$4.50");
  });
});

describe("calculatePortfolioSummary", () => {
  it("computes totals, ROI, and category breakdowns accurately", () => {
    const summary = calculatePortfolioSummary([
      { category: "mtg", quantity: 2, costBasisCents: 5000, marketValueCents: 7500 },
      { category: "baseball", quantity: 1, costBasisCents: 10000, marketValueCents: 12500 },
    ]);

    expect(summary.uniqueCards).toBe(2);
    expect(summary.totalQuantity).toBe(3);
    expect(summary.totalCostBasisCents).toBe(20000);
    expect(summary.totalMarketValueCents).toBe(27500);
    expect(summary.unrealizedGainLossCents).toBe(7500);
    expect(summary.roiPercent).toBe(37.5);
    expect(summary.byCategory.mtg.totalQuantity).toBe(2);
    expect(summary.byCategory.baseball.gainLossCents).toBe(2500);
    expect(summary.byCategory.football).toBeUndefined();
  });

  it("supports custom/top-20 categories and optional activeCategories pre-seeding", () => {
    const summary = calculatePortfolioSummary(
      [{ category: "marvel", quantity: 1, costBasisCents: 1000, marketValueCents: 2500 }],
      ["marvel", "hockey"]
    );
    expect(summary.byCategory.marvel.marketValueCents).toBe(2500);
    expect(summary.byCategory.hockey.cardCount).toBe(0);
  });

  it("excludes unknown cost basis cards from tracked P&L and ROI% while keeping total value", () => {
    const summary = calculatePortfolioSummary([
      {
        category: "mtg",
        quantity: 1,
        costBasisCents: 10000,
        costBasisSource: "manual",
        marketValueCents: 15000,
      },
      {
        category: "pokemon",
        quantity: 1,
        costBasisCents: 0,
        costBasisSource: "unknown",
        marketValueCents: 20000,
      },
      {
        category: "baseball",
        quantity: 1,
        costBasisCents: 0,
        costBasisSource: "pulled",
        marketValueCents: 5000,
      },
    ]);

    expect(summary.totalMarketValueCents).toBe(40000);
    expect(summary.trackedCostBasisCents).toBe(10000);
    expect(summary.trackedMarketValueCents).toBe(20000);
    expect(summary.unrealizedGainLossCents).toBe(10000);
    expect(summary.roiPercent).toBe(100);
    expect(summary.trackedCardCount).toBe(2);
    expect(summary.untrackedCostCardCount).toBe(1);
  });
});
