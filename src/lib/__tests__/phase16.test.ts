import { describe, expect, it } from "vitest";
import { buildWeeklyDigest, calculateThesisRoi, getIsoWeekKey } from "../digest";

describe("Phase 16: Collector Journal & Weekly Digest", () => {
  it("builds weekly digest with 7D change, top gainer/loser, and counts", () => {
    const now = Date.parse("2026-11-19T12:00:00Z");
    const d8 = now - 8 * 86_400_000;
    const d1 = now - 1 * 86_400_000;

    const digest = buildWeeklyDigest({
      history: [
        {
          date: "2026-11-11",
          timestamp: d8,
          marketValueCents: 10000,
          costBasisCents: 8000,
          cardCount: 2,
        },
        {
          date: "2026-11-18",
          timestamp: d1,
          marketValueCents: 12500,
          costBasisCents: 8000,
          cardCount: 2,
        },
      ],
      cards: [
        { id: "c1", name: "Sheoldred", setName: "DMU", marketValueCents: 9000 },
        { id: "c2", name: "Ragavan", setName: "MH2", marketValueCents: 3500 },
      ],
      snapshots: [
        { cardId: "c1", marketValueCents: 6000, recordedAt: d8 },
        { cardId: "c1", marketValueCents: 9000, recordedAt: d1 },
        { cardId: "c2", marketValueCents: 4000, recordedAt: d8 },
        { cardId: "c2", marketValueCents: 3500, recordedAt: d1 },
      ],
      sellSignalsCount: 1,
      staleSyncCount: 3,
      nowMs: now,
    });

    expect(digest.weekKey).toBe(getIsoWeekKey(now));
    expect(digest.sevenDayDeltaCents).toBe(2500);
    expect(digest.sevenDayDeltaPercent).toBe(25);
    expect(digest.topGainer?.name).toBe("Sheoldred");
    expect(digest.topLoser?.name).toBe("Ragavan");
    expect(digest.sellSignalsCount).toBe(1);
    expect(digest.staleSyncCount).toBe(3);
  });

  it("calculates realized ROI grouped by buy thesis", () => {
    const roi = calculateThesisRoi([
      { buyThesis: "playoff_hold", quantity: 2, costBasisCents: 2000, salePriceCents: 3500 },
      { buyThesis: "flip", quantity: 1, costBasisCents: 5000, salePriceCents: 4500 },
      { buyThesis: "", quantity: 1, costBasisCents: 1000, salePriceCents: 2000 },
    ]);

    expect(roi).toHaveLength(2);
    expect(roi[0].label).toBe("Playoff Hold");
    expect(roi[0].realizedGainLossCents).toBe(3000);
    expect(roi[0].roiPercent).toBe(75);
    expect(roi[1].label).toBe("Quick Flip");
    expect(roi[1].realizedGainLossCents).toBe(-500);
  });
});
