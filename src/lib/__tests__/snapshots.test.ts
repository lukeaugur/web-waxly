import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import {
  getCardAthMapFromDb,
  getRecentSnapshotsForTicker,
  getSnapshotsSince,
  groupSnapshotsByCard,
} from "../snapshots";

describe("Snapshot grouping & scoped SQL queries", () => {
  it("groups snapshots by cardId while preserving order", () => {
    const grouped = groupSnapshotsByCard([
      { cardId: "c1", marketValueCents: 1000, recordedAt: 1 },
      { cardId: "c2", marketValueCents: 2000, recordedAt: 2 },
      { cardId: "c1", marketValueCents: 1200, recordedAt: 3 },
    ]);

    expect(grouped.size).toBe(2);
    expect(grouped.get("c1")?.map((s) => s.marketValueCents)).toEqual([1000, 1200]);
    expect(grouped.get("c2")?.map((s) => s.marketValueCents)).toEqual([2000]);
  });

  it("queries scoped ticker snapshots (24h window + latest pre-window baseline) and SQL ATH", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = 10_000_000_000;
      const hour = 3_600_000;

      db.insert(cards)
        .values([
          {
            id: "c1",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Active Card",
            costBasisCents: 1000,
            marketValueCents: 1500,
            createdAt: now - 90 * 24 * hour,
            updatedAt: now,
          },
          {
            id: "c2",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Stale Card",
            costBasisCents: 1000,
            marketValueCents: 2000,
            createdAt: now - 90 * 24 * hour,
            updatedAt: now - 10 * 24 * hour,
          },
        ])
        .run();

      db.insert(priceSnapshots)
        .values([
          // c1 had an old peak of 3000, a pre-window baseline of 1200, and a 24h update of 1500
          { id: "s1", cardId: "c1", marketValueCents: 3000, source: "api", recordedAt: now - 60 * 24 * hour },
          { id: "s2", cardId: "c1", marketValueCents: 1200, source: "api", recordedAt: now - 48 * hour },
          { id: "s3", cardId: "c1", marketValueCents: 1500, source: "api", recordedAt: now - 2 * hour },
          // c2 only has old snapshots (>24h)
          { id: "s4", cardId: "c2", marketValueCents: 2500, source: "api", recordedAt: now - 40 * 24 * hour },
        ])
        .run();

      const recent30d = getSnapshotsSince(db, now - 30 * 24 * hour);
      expect(recent30d.map((s) => s.marketValueCents)).toEqual([1200, 1500]);

      const tickerSnaps = getRecentSnapshotsForTicker(db, now);
      // Should include c1's latest pre-window baseline (1200) + 24h snap (1500), excluding s1 and stale c2
      expect(tickerSnaps.map((s) => s.marketValueCents)).toEqual([1200, 1500]);

      // Scoping to specific cardIds excludes other users' or non-owned cards
      expect(getRecentSnapshotsForTicker(db, now, ["c1"]).map((s) => s.marketValueCents)).toEqual([
        1200, 1500,
      ]);
      expect(getRecentSnapshotsForTicker(db, now, ["other-card"])).toEqual([]);

      const athMap = getCardAthMapFromDb(db, [
        { id: "c1", marketValueCents: 1500 },
        { id: "c2", marketValueCents: 2000 },
      ]);
      expect(athMap.c1).toEqual({ athCents: 3000, offPeakPercent: -50, atAth: false });
      expect(athMap.c2).toEqual({ athCents: 2500, offPeakPercent: -20, atAth: false });
    } finally {
      sqlite.close();
    }
  });
});
