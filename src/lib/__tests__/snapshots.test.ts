import { describe, expect, it } from "vitest";
import { groupSnapshotsByCard } from "../snapshots";

describe("Snapshot grouping", () => {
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
});
