import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { cards, portfolioDailySnapshots, priceSnapshots } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import {
  buildPortfolioHistory,
  filterPortfolioHistoryByRange,
  getOrBackfillPortfolioHistory,
} from "../portfolioHistory";

const day = (isoDate: string, hour = 12) =>
  Date.parse(`${isoDate}T${String(hour).padStart(2, "0")}:00:00.000Z`);

describe("buildPortfolioHistory", () => {
  it("returns empty array when there are no cards", () => {
    expect(buildPortfolioHistory([], [])).toEqual([]);
  });

  it("carries forward latest card prices across days and multiplies by quantity", () => {
    const cards = [
      { id: "c1", quantity: 2, costBasisCents: 1000, marketValueCents: 1500 },
      { id: "c2", quantity: 1, costBasisCents: 5000, marketValueCents: 6000 },
    ];
    const snapshots = [
      // Day 1: c1 added at $10.00, then updated same day to $12.00 -> qty 2 = $24.00
      { cardId: "c1", marketValueCents: 1000, recordedAt: day("2026-11-01", 9) },
      { cardId: "c1", marketValueCents: 1200, recordedAt: day("2026-11-01", 18) },
      // Day 3: c2 added at $55.00 -> total = $24.00 + $55.00 = $79.00
      { cardId: "c2", marketValueCents: 5500, recordedAt: day("2026-11-03", 10) },
      // Day 5: c1 synced to $15.00, c2 synced to $60.00 -> total = $30.00 + $60.00 = $90.00
      { cardId: "c1", marketValueCents: 1500, recordedAt: day("2026-11-05", 10) },
      { cardId: "c2", marketValueCents: 6000, recordedAt: day("2026-11-05", 10) },
    ];

    const history = buildPortfolioHistory(cards, snapshots, day("2026-11-05", 15));

    expect(history).toEqual([
      {
        date: "2026-11-01",
        timestamp: Date.parse("2026-11-01T00:00:00.000Z"),
        marketValueCents: 2400,
        costBasisCents: 2000,
        cardCount: 1,
      },
      {
        date: "2026-11-03",
        timestamp: Date.parse("2026-11-03T00:00:00.000Z"),
        marketValueCents: 7900,
        costBasisCents: 7000,
        cardCount: 2,
      },
      {
        date: "2026-11-05",
        timestamp: Date.parse("2026-11-05T00:00:00.000Z"),
        marketValueCents: 9000,
        costBasisCents: 7000,
        cardCount: 2,
      },
    ]);
  });

  it("appends today's current valuation if cards have no snapshots or changed since last snapshot", () => {
    const cards = [
      { id: "c1", quantity: 1, costBasisCents: 1000, marketValueCents: 2500 },
    ];
    const historyNoSnaps = buildPortfolioHistory(cards, [], day("2026-11-10", 12));
    expect(historyNoSnaps).toHaveLength(1);
    expect(historyNoSnaps[0].date).toBe("2026-11-10");
    expect(historyNoSnaps[0].marketValueCents).toBe(2500);

    const historyStaleSnap = buildPortfolioHistory(
      cards,
      [{ cardId: "c1", marketValueCents: 2000, recordedAt: day("2026-11-08", 12) }],
      day("2026-11-10", 12)
    );
    expect(historyStaleSnap.map((p) => [p.date, p.marketValueCents])).toEqual([
      ["2026-11-08", 2000],
      ["2026-11-10", 2500],
    ]);
  });

  it("scales linearly over 1,000+ cards and 365 days using incremental running totals", () => {
    const cardCount = 1000;
    const days = 365;
    const startMs = Date.parse("2025-11-20T12:00:00.000Z");
    const cards = Array.from({ length: cardCount }, (_, i) => ({
      id: `c-${i}`,
      quantity: 1,
      costBasisCents: 1000,
      marketValueCents: 1500,
    }));

    const snapshots: Array<{ cardId: string; marketValueCents: number; recordedAt: number }> = [];
    // Initial snapshot for all 1,000 cards on day 0, then 5 card updates per day across 365 days
    for (let i = 0; i < cardCount; i++) {
      snapshots.push({ cardId: `c-${i}`, marketValueCents: 1000, recordedAt: startMs });
    }
    for (let d = 1; d < days; d++) {
      const ts = startMs + d * 86_400_000;
      for (let k = 0; k < 5; k++) {
        const idx = (d * 5 + k) % cardCount;
        snapshots.push({ cardId: `c-${idx}`, marketValueCents: 1500, recordedAt: ts });
      }
    }

    const history = buildPortfolioHistory(cards, snapshots, startMs + days * 86_400_000);
    expect(history.length).toBeGreaterThanOrEqual(days);
    expect(history[0].marketValueCents).toBe(1_000_000);
    expect(history[0].costBasisCents).toBe(1_000_000);
    expect(history[history.length - 1].marketValueCents).toBe(1_500_000);
  });
});

describe("filterPortfolioHistoryByRange", () => {
  const points = [
    { date: "2026-08-01", timestamp: Date.parse("2026-08-01T00:00:00.000Z"), marketValueCents: 1000, costBasisCents: 800, cardCount: 1 },
    { date: "2026-10-25", timestamp: Date.parse("2026-10-25T00:00:00.000Z"), marketValueCents: 1200, costBasisCents: 800, cardCount: 1 },
    { date: "2026-11-15", timestamp: Date.parse("2026-11-15T00:00:00.000Z"), marketValueCents: 1500, costBasisCents: 800, cardCount: 1 },
    { date: "2026-11-19", timestamp: Date.parse("2026-11-19T00:00:00.000Z"), marketValueCents: 1600, costBasisCents: 800, cardCount: 1 },
  ];

  const now = day("2026-11-19", 18);

  it("returns all points for 'all'", () => {
    expect(filterPortfolioHistoryByRange(points, "all", now)).toHaveLength(4);
  });

  it("filters to 7d and 30d windows", () => {
    expect(filterPortfolioHistoryByRange(points, "7d", now).map((p) => p.date)).toEqual([
      "2026-11-15",
      "2026-11-19",
    ]);
    expect(filterPortfolioHistoryByRange(points, "30d", now).map((p) => p.date)).toEqual([
      "2026-10-25",
      "2026-11-15",
      "2026-11-19",
    ]);
  });
});

describe("Materialized portfolio_daily_snapshots", () => {
  it("backfills from price_snapshots once and preserves historical days when quantities change", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const d1 = day("2026-11-10", 12);
      const d2 = day("2026-11-20", 12);
      const today = day("2026-11-22", 12);

      db.insert(cards)
        .values({
          id: "c1",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Sheoldred",
          quantity: 2,
          costBasisCents: 5000,
          marketValueCents: 8000,
          createdAt: d1,
          updatedAt: today,
        })
        .run();

      db.insert(priceSnapshots)
        .values([
          { id: "s1", cardId: "c1", marketValueCents: 6000, source: "api", recordedAt: d1 },
          { id: "s2", cardId: "c1", marketValueCents: 7500, source: "api", recordedAt: d2 },
        ])
        .run();

      // First call backfills 2026-11-10 ($120), 2026-11-20 ($150), and today ($160)
      const first = getOrBackfillPortfolioHistory(db, today);
      expect(first.map((p) => [p.date, p.marketValueCents])).toEqual([
        ["2026-11-10", 12000],
        ["2026-11-20", 15000],
        ["2026-11-22", 16000],
      ]);

      // Reduce quantity to 1 today — historical days in portfolio_daily_snapshots must stay immutable!
      db.update(cards).set({ quantity: 1 }).where(eq(cards.id, "c1")).run();

      const second = getOrBackfillPortfolioHistory(db, today);
      expect(second.map((p) => [p.date, p.marketValueCents])).toEqual([
        ["2026-11-10", 12000],
        ["2026-11-20", 15000],
        ["2026-11-22", 8000],
      ]);

      const stored = db.select().from(portfolioDailySnapshots).all();
      expect(stored).toHaveLength(3);
    } finally {
      sqlite.close();
    }
  });

  it("clears stale portfolio_daily_snapshots and returns [] when the vault has 0 owned cards", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      const now = day("2026-12-17", 12);
      db.insert(portfolioDailySnapshots)
        .values({
          userId: "waxly-test-user",
          date: "2026-12-04",
          timestamp: day("2026-12-04", 0),
          marketValueCents: 170,
          costBasisCents: 100,
          cardCount: 1,
          updatedAt: day("2026-12-04", 12),
        })
        .run();

      const history = getOrBackfillPortfolioHistory(db, now, "waxly-test-user");
      expect(history).toEqual([]);
      expect(db.select().from(portfolioDailySnapshots).all()).toHaveLength(0);
    } finally {
      sqlite.close();
    }
  });
});
