import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import { queryPortfolioSummarySql } from "../portfolioQuery";

describe("queryPortfolioSummarySql", () => {
  it("aggregates active card KPIs by category in SQLite and excludes sold & wanted cards", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = 1000;
      db.insert(cards)
        .values([
          {
            id: "c1",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Black Lotus",
            status: "vaulted",
            quantity: 2,
            costBasisCents: 1000,
            marketValueCents: 2500,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "c2",
            userId: TEST_USER_ID,
            category: "baseball",
            name: "Shohei Ohtani",
            status: "for_trade",
            quantity: 1,
            costBasisCents: 500,
            marketValueCents: 900,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "c3",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Sold Card",
            status: "sold",
            quantity: 1,
            costBasisCents: 999,
            marketValueCents: 9999,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "c4",
            userId: TEST_USER_ID,
            category: "pokemon",
            name: "Wanted Charizard",
            status: "wanted",
            quantity: 1,
            costBasisCents: 0,
            marketValueCents: 50000,
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      const summary = queryPortfolioSummarySql(db);
      expect(summary.totalQuantity).toBe(3);
      expect(summary.uniqueCards).toBe(2);
      expect(summary.totalCostBasisCents).toBe(2500);
      expect(summary.totalMarketValueCents).toBe(5900);
      expect(summary.unrealizedGainLossCents).toBe(3400);
      expect(summary.byCategory.mtg.marketValueCents).toBe(5000);
      expect(summary.byCategory.baseball.marketValueCents).toBe(900);
      expect(summary.byCategory.pokemon).toBeUndefined();

      const seededSummary = queryPortfolioSummarySql(db, undefined, ["pokemon"]);
      expect(seededSummary.byCategory.pokemon.totalQuantity).toBe(0);
    } finally {
      sqlite.close();
    }
  });
});
