import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { cards, sales } from "@/db/schema";
import { ensureTestUser, seedDatabase, TEST_USER_ID } from "@/db/seed";
import { calculateSalesSummary } from "../portfolio";
import { recordCardSale, SaleDomainError, undoCardSale } from "../sales";

describe("Sales ledger & realized gains", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it("calculates net realized gain/loss across multiple sales including fees and shipping", () => {
    const summary = calculateSalesSummary([
      { quantity: 2, costBasisCents: 1000, salePriceCents: 1500, feesCents: 300, shippingCents: 100 }, // +$6.00 net
      { quantity: 1, costBasisCents: 5000, salePriceCents: 4200 }, // -$8.00 net
    ]);

    expect(summary).toEqual({
      totalSalesCount: 2,
      totalQuantitySold: 3,
      totalProceedsCents: 7200,
      totalFeesCents: 300,
      totalShippingCents: 100,
      netProceedsCents: 6800,
      totalCostBasisCents: 7000,
      realizedGainLossCents: -200,
    });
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
        userId: TEST_USER_ID,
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

  it("soft-archives sold-out cards on final sale and restores them when undoing sale", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    ensureTestUser(db);
    const now = Date.now();

    db.insert(cards)
      .values({
        id: "card-1",
        userId: TEST_USER_ID,
        category: "mtg",
        name: "Rhystic Study",
        setName: "Prophecy",
        cardNumber: "45",
        condition: "NM",
        status: "vaulted",
        quantity: 1,
        costBasisCents: 2000,
        marketValueCents: 4500,
        attributes: "{}",
        notes: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const result = recordCardSale(
      db,
      "card-1",
      {
        quantity: 1,
        salePriceCents: 4500,
        feesCents: 500,
        shippingCents: 150,
        platform: "eBay",
        notes: "",
      },
      now
    );

    expect(result.archived).toBe(true);
    expect(result.remainingQuantity).toBe(0);

    const archivedCard = db.select().from(cards).where(eq(cards.id, "card-1")).get();
    expect(archivedCard?.status).toBe("sold");
    expect(archivedCard?.quantity).toBe(0);

    // Undoing the sale restores quantity=1 and status="vaulted"
    const restored = undoCardSale(db, result.sale.id, now + 1000);
    expect(restored).toEqual({ restoredCardId: "card-1", restoredQuantity: 1 });

    const activeCard = db.select().from(cards).where(eq(cards.id, "card-1")).get();
    expect(activeCard?.status).toBe("vaulted");
    expect(activeCard?.quantity).toBe(1);
  });

  it("allows only one winner when claiming the last copy and prevents double-undo", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    ensureTestUser(db);
    const now = Date.now();

    db.insert(cards)
      .values({
        id: "card-last",
        userId: TEST_USER_ID,
        category: "mtg",
        name: "Black Lotus",
        setName: "Alpha",
        cardNumber: "232",
        condition: "HP",
        status: "vaulted",
        quantity: 1,
        costBasisCents: 100_000,
        marketValueCents: 500_000,
        attributes: "{}",
        notes: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const saleInput = {
      quantity: 1,
      salePriceCents: 500_000,
      feesCents: 0,
      shippingCents: 0,
      platform: "Direct",
      notes: "",
    };

    const first = recordCardSale(db, "card-last", saleInput, now, TEST_USER_ID);
    expect(first.archived).toBe(true);

    expect(() => recordCardSale(db, "card-last", saleInput, now + 1, TEST_USER_ID)).toThrow(
      SaleDomainError
    );

    // Cross-tenant sale & undo must fail cleanly
    expect(() =>
      recordCardSale(db, "card-last", saleInput, now + 1, "other-user")
    ).toThrow("Card not found");
    expect(() => undoCardSale(db, first.sale.id, now + 2, "other-user")).toThrow(
      "Sale record not found"
    );

    // Invalid quantity / negative money must fail before mutating inventory
    expect(() =>
      recordCardSale(db, "card-last", { ...saleInput, quantity: 0 }, now + 1, TEST_USER_ID)
    ).toThrow("Sale quantity must be a positive integer");
    expect(() =>
      recordCardSale(db, "card-last", { ...saleInput, feesCents: -10 }, now + 1, TEST_USER_ID)
    ).toThrow("feesCents must be a non-negative integer");

    const undone = undoCardSale(db, first.sale.id, now + 2, TEST_USER_ID);
    expect(undone).toEqual({ restoredCardId: "card-last", restoredQuantity: 1 });
    expect(() => undoCardSale(db, first.sale.id, now + 3, TEST_USER_ID)).toThrow(
      "Sale record not found"
    );
  });

  it("preserves promoted buyThesis column even when attributes JSON is empty", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    ensureTestUser(db);

    const now = Date.now();
    db.insert(cards)
      .values({
        id: "thesis-card",
        userId: TEST_USER_ID,
        category: "baseball",
        name: "Shohei Ohtani",
        condition: "NM",
        status: "vaulted",
        quantity: 2,
        costBasisCents: 1000,
        marketValueCents: 3000,
        buyThesis: "long_term_pc",
        attributes: "{}",
        notes: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const result = recordCardSale(
      db,
      "thesis-card",
      {
        quantity: 1,
        salePriceCents: 3500,
        feesCents: 300,
        shippingCents: 400,
        platform: "eBay",
        notes: "",
      },
      now,
      TEST_USER_ID
    );
    expect(result.sale.buyThesis).toBe("long_term_pc");
    expect(result.remainingQuantity).toBe(1);
  });
});
