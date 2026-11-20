import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { cards, sales } from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import { calculateSalesSummary } from "@/lib/portfolio";
import { bulkCardsSchema, sellCardSchema } from "@/lib/validation";

describe("Phase 8: sales summary, validation & SQLite schema", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it("calculates realized gain/loss across multiple sales", () => {
    const summary = calculateSalesSummary([
      { quantity: 2, costBasisCents: 1000, salePriceCents: 1500 }, // +$10.00
      { quantity: 1, costBasisCents: 5000, salePriceCents: 4200 }, // -$8.00
    ]);

    expect(summary).toEqual({
      totalSalesCount: 2,
      totalQuantitySold: 3,
      totalProceedsCents: 7200,
      totalCostBasisCents: 7000,
      realizedGainLossCents: 200,
    });
  });

  it("validates bulkCardsSchema and sellCardSchema", () => {
    expect(
      bulkCardsSchema.safeParse({
        cardIds: ["c1", "c2"],
        action: "status",
        status: "for_trade",
      }).success
    ).toBe(true);

    expect(
      bulkCardsSchema.safeParse({
        cardIds: [],
        action: "delete",
      }).success
    ).toBe(false);

    expect(
      sellCardSchema.safeParse({
        quantity: 1,
        salePriceCents: 2500,
        platform: "eBay",
      }).success
    ).toBe(true);
  });

  it("persists card status and sales ledger rows in SQLite", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    seedDatabase(db);

    const allCards = db.select().from(cards).all();
    expect(allCards.every((c) => c.status === "vaulted")).toBe(true);

    const target = allCards[0];
    db.update(cards)
      .set({ status: "for_trade" })
      .where(eq(cards.id, target.id))
      .run();

    const updated = db.select().from(cards).where(eq(cards.id, target.id)).get();
    expect(updated?.status).toBe("for_trade");

    db.insert(sales)
      .values({
        id: "sale-1",
        cardId: target.id,
        cardName: target.name,
        category: target.category,
        setName: target.setName,
        quantity: 1,
        costBasisCents: target.costBasisCents,
        salePriceCents: target.marketValueCents + 500,
        platform: "TCGplayer",
        notes: "Sold in person",
        soldAt: Date.now(),
      })
      .run();

    const logged = db.select().from(sales).all();
    expect(logged).toHaveLength(1);
    expect(logged[0].platform).toBe("TCGplayer");
  });
});
