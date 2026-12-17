import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import { queryCardsPage } from "../cardsQuery";

describe("Server-side cards pagination & filtering", () => {
  it("filters out sold cards by default, sorts, and returns accurate total + page slice", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = 10_000_000;
      db.insert(cards)
        .values([
          {
            id: "c1",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Alpha Card",
            status: "vaulted",
            quantity: 1,
            costBasisCents: 1000,
            marketValueCents: 2000,
            createdAt: now,
            updatedAt: now + 1,
          },
          {
            id: "c2",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Beta Card",
            status: "vaulted",
            quantity: 2,
            costBasisCents: 1000,
            marketValueCents: 5000,
            createdAt: now,
            updatedAt: now + 2,
          },
          {
            id: "c3",
            userId: TEST_USER_ID,
            category: "pokemon",
            name: "Charizard",
            status: "vaulted",
            quantity: 1,
            costBasisCents: 1000,
            marketValueCents: 3000,
            createdAt: now,
            updatedAt: now + 3,
          },
          {
            id: "c4",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Sold Card",
            status: "sold",
            quantity: 0,
            costBasisCents: 1000,
            marketValueCents: 9999,
            createdAt: now,
            updatedAt: now + 4,
          },
          {
            id: "c5",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Wanted Card",
            status: "wanted",
            quantity: 1,
            costBasisCents: 0,
            marketValueCents: 8888,
            createdAt: now,
            updatedAt: now + 5,
          },
        ])
        .run();

      // Default status="all" excludes sold & wanted (total=3), sorted by value desc
      const page1 = queryCardsPage(db, { sort: "value", limit: 2, offset: 0 });
      expect(page1.total).toBe(3);
      expect(page1.cards.map((c) => c.id)).toEqual(["c2", "c3"]);

      const page2 = queryCardsPage(db, { sort: "value", limit: 2, offset: 2 });
      expect(page2.total).toBe(3);
      expect(page2.cards.map((c) => c.id)).toEqual(["c1"]);

      // Explicit status="sold" returns archived card
      const soldOnly = queryCardsPage(db, { status: "sold" });
      expect(soldOnly.total).toBe(1);
      expect(soldOnly.cards[0]?.id).toBe("c4");

      // Explicit status="wanted" returns want list card
      const wantedOnly = queryCardsPage(db, { status: "wanted" });
      expect(wantedOnly.total).toBe(1);
      expect(wantedOnly.cards[0]?.id).toBe("c5");

      // FTS5 prefix search across name
      const ftsMatch = queryCardsPage(db, { q: "Char" });
      expect(ftsMatch.total).toBe(1);
      expect(ftsMatch.cards[0]?.id).toBe("c3");
    } finally {
      sqlite.close();
    }
  });

  it("supports triage quick-filters (missing_image, unknown_cost, stale_sync, low_confidence)", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      const staleTs = now - 45 * 24 * 60 * 60 * 1000;
      db.insert(cards)
        .values([
          {
            id: "t1",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "No Image Card",
            status: "vaulted",
            quantity: 1,
            imageUrl: null,
            costBasisCents: 1000,
            costBasisSource: "manual",
            lastPriceSyncAt: now,
            priceConfidence: "high",
            marketValueCents: 1500,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "t2",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Unknown Cost Card",
            status: "vaulted",
            quantity: 1,
            imageUrl: "https://example.com/a.jpg",
            costBasisCents: 0,
            costBasisSource: "unknown",
            lastPriceSyncAt: now,
            priceConfidence: "high",
            marketValueCents: 1500,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "t3",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Pulled Zero Cost Card",
            status: "vaulted",
            quantity: 1,
            imageUrl: "https://example.com/b.jpg",
            costBasisCents: 0,
            costBasisSource: "pulled",
            lastPriceSyncAt: staleTs,
            priceConfidence: "low",
            marketValueCents: 1500,
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      expect(queryCardsPage(db, { triage: "missing_image" }).cards.map((c) => c.id)).toEqual(["t1"]);
      expect(queryCardsPage(db, { triage: "unknown_cost" }).cards.map((c) => c.id)).toEqual(["t2"]);
      expect(queryCardsPage(db, { triage: "stale_sync" }).cards.map((c) => c.id)).toEqual(["t3"]);
      expect(queryCardsPage(db, { triage: "low_confidence" }).cards.map((c) => c.id)).toEqual([
        "t3",
      ]);
    } finally {
      sqlite.close();
    }
  });
});
