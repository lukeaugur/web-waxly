import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import { queryBinderStats } from "../bindersQuery";

describe("queryBinderStats", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it("aggregates active cards by collectionId and excludes sold cards", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    ensureTestUser(db);

    db.insert(collections)
      .values({
        id: "b1",
        userId: TEST_USER_ID,
        name: "Vault",
        type: "binder",
        description: "",
        createdAt: 1000,
      })
      .run();

    db.insert(cards)
      .values([
        {
          id: "c1",
          userId: TEST_USER_ID,
          collectionId: "b1",
          category: "mtg",
          name: "Card A",
          setName: "Alpha",
          cardNumber: "1",
          condition: "NM",
          status: "vaulted",
          quantity: 2,
          costBasisCents: 500,
          marketValueCents: 1200,
          attributes: "{}",
          notes: "",
          createdAt: 1000,
          updatedAt: 1000,
        },
        {
          id: "c2",
          userId: TEST_USER_ID,
          collectionId: "b1",
          category: "mtg",
          name: "Card Sold",
          setName: "Alpha",
          cardNumber: "2",
          condition: "NM",
          status: "sold",
          quantity: 3,
          costBasisCents: 100,
          marketValueCents: 999,
          attributes: "{}",
          notes: "",
          createdAt: 1000,
          updatedAt: 1000,
        },
        {
          id: "c3",
          userId: TEST_USER_ID,
          collectionId: null,
          category: "pokemon",
          name: "Loose Card",
          setName: "Base",
          cardNumber: "4",
          condition: "LP",
          status: "for_trade",
          quantity: 1,
          costBasisCents: 300,
          marketValueCents: 700,
          attributes: "{}",
          notes: "",
          createdAt: 1000,
          updatedAt: 1000,
        },
        {
          id: "c4",
          userId: TEST_USER_ID,
          collectionId: "b1",
          category: "mtg",
          name: "Card Wanted",
          setName: "Alpha",
          cardNumber: "3",
          condition: "NM",
          status: "wanted",
          quantity: 2,
          costBasisCents: 200,
          marketValueCents: 1500,
          attributes: "{}",
          notes: "",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ])
      .run();

    const stats = queryBinderStats(db);
    expect(stats.b1).toEqual({
      qty: 2,
      marketCents: 2400,
      costCents: 1000,
      trackedMarketCents: 2400,
      trackedCostCents: 1000,
    });
    expect(stats.unassigned).toEqual({
      qty: 1,
      marketCents: 700,
      costCents: 300,
      trackedMarketCents: 700,
      trackedCostCents: 300,
    });
  });
});
