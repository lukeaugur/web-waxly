import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards, sales } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import {
  queryTransactionsPage,
  queryTransactionsSummary,
} from "../transactionsQuery";

describe("Server-side transactions pagination & summary", () => {
  it("computes SQL summary totals and paginates/searches across purchases and sales", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = 1_700_000_000_000;

      db.insert(cards)
        .values([
          {
            id: "card-1",
            userId: TEST_USER_ID,
            category: "pokemon",
            name: "Pikachu VMAX",
            setName: "Vivid Voltage",
            status: "vaulted",
            quantity: 2,
            costBasisCents: 1500,
            marketValueCents: 2500,
            createdAt: now + 100,
            updatedAt: now + 100,
          },
          {
            id: "card-3",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Lightning Bolt",
            setName: "Beta",
            status: "vaulted",
            quantity: 1,
            costBasisCents: 5000,
            marketValueCents: 6000,
            createdAt: now + 300,
            updatedAt: now + 300,
          },
        ])
        .run();

      db.insert(sales)
        .values({
          id: "sale-1",
          userId: TEST_USER_ID,
          cardId: "card-1",
          category: "pokemon",
          cardName: "Pikachu V",
          setName: "Vivid Voltage",
          quantity: 1,
          costBasisCents: 1000,
          salePriceCents: 2200,
          feesCents: 200,
          shippingCents: 100,
          platform: "eBay",
          notes: "",
          soldAt: now + 400,
        })
        .run();

      const summary = queryTransactionsSummary(db, TEST_USER_ID);
      expect(summary.totalPurchasedQty).toBe(4); // 2 + 1 active + 1 sold
      expect(summary.totalPurchasedCostCents).toBe(9000); // (1500*2 + 5000) + 1000
      expect(summary.salesSummary.totalSalesCount).toBe(1);
      expect(summary.salesSummary.realizedGainLossCents).toBe(900); // 2200 - 300 - 1000

      const allPage = queryTransactionsPage(db, {
        userId: TEST_USER_ID,
        tab: "all",
        limit: 2,
        offset: 0,
      });
      expect(allPage.counts).toEqual({ all: 3, sales: 1, purchases: 2 });
      expect(allPage.activity).toHaveLength(2);
      expect(allPage.activity[0].key).toBe("sale-sale-1");
      expect(allPage.activity[1].key).toBe("purchase-card-3");

      const searchPage = queryTransactionsPage(db, {
        userId: TEST_USER_ID,
        tab: "all",
        q: "Pikachu",
        limit: 25,
        offset: 0,
      });
      expect(searchPage.counts).toEqual({ all: 2, sales: 1, purchases: 1 });
      expect(searchPage.activity.map((a) => a.cardName)).toEqual(["Pikachu V", "Pikachu VMAX"]);

      const salesOnly = queryTransactionsPage(db, {
        userId: TEST_USER_ID,
        tab: "sales",
        limit: 25,
        offset: 0,
      });
      expect(salesOnly.sales).toHaveLength(1);
      expect(salesOnly.sales[0].platform).toBe("eBay");

      const purchasesOnly = queryTransactionsPage(db, {
        userId: TEST_USER_ID,
        tab: "purchases",
        limit: 25,
        offset: 0,
      });
      expect(purchasesOnly.purchases).toHaveLength(2);
    } finally {
      sqlite.close();
    }
  });

  it("clamps negative fees and shipping to zero in summary and activity P&L", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      db.insert(sales)
        .values({
          id: "sale-neg",
          userId: TEST_USER_ID,
          cardId: null,
          category: "mtg",
          cardName: "Black Lotus",
          setName: "Alpha",
          quantity: 1,
          costBasisCents: 1000,
          salePriceCents: 5000,
          feesCents: -250,
          shippingCents: -100,
          platform: "Direct",
          notes: "",
          soldAt: 1_700_000_001_000,
        })
        .run();

      const summary = queryTransactionsSummary(db, TEST_USER_ID);
      expect(summary.salesSummary.totalFeesCents).toBe(0);
      expect(summary.salesSummary.totalShippingCents).toBe(0);
      expect(summary.salesSummary.realizedGainLossCents).toBe(4000);

      const page = queryTransactionsPage(db, { userId: TEST_USER_ID, tab: "all" });
      expect(page.activity[0].pnlCents).toBe(4000);
    } finally {
      sqlite.close();
    }
  });
});
