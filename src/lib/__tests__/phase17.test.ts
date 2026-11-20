import { describe, expect, it } from "vitest";
import { buildPriceTickerItems, calculateCardAth } from "../tickerAndAth";

describe("Phase 17: Price Ticker & ATH Tracking", () => {
  it("builds top 10 gainers and top 10 losers of the day", () => {
    const nowMs = 10_000_000_000;
    const hour = 3_600_000;

    const cards = [
      ...Array.from({ length: 12 }, (_, i) => ({
        id: `g${i + 1}`,
        name: `Gainer ${i + 1}`,
        marketValueCents: 1000 + (i + 1) * 100,
      })),
      ...Array.from({ length: 12 }, (_, i) => ({
        id: `l${i + 1}`,
        name: `Loser ${i + 1}`,
        marketValueCents: 1000 - (i + 1) * 50,
      })),
      { id: "stale", name: "Stale Card", marketValueCents: 5000 },
      { id: "flat", name: "Unchanged", marketValueCents: 1000 },
    ];

    const snapshots = [
      ...Array.from({ length: 12 }, (_, i) => [
        { cardId: `g${i + 1}`, marketValueCents: 1000, recordedAt: nowMs - 30 * hour },
        { cardId: `g${i + 1}`, marketValueCents: 1000 + (i + 1) * 100, recordedAt: nowMs - 2 * hour },
      ]).flat(),
      ...Array.from({ length: 12 }, (_, i) => [
        { cardId: `l${i + 1}`, marketValueCents: 1000, recordedAt: nowMs - 5 * hour },
        { cardId: `l${i + 1}`, marketValueCents: 1000 - (i + 1) * 50, recordedAt: nowMs - hour },
      ]).flat(),
      // Stale card has no snapshot within 24h
      { cardId: "stale", marketValueCents: 1000, recordedAt: nowMs - 72 * hour },
      { cardId: "stale", marketValueCents: 5000, recordedAt: nowMs - 48 * hour },
      // Flat card has zero delta
      { cardId: "flat", marketValueCents: 1000, recordedAt: nowMs - 4 * hour },
      { cardId: "flat", marketValueCents: 1000, recordedAt: nowMs - hour },
    ];

    const items = buildPriceTickerItems(cards, snapshots, { nowMs });
    expect(items).toHaveLength(20);

    const gainers = items.filter((i) => i.deltaCents > 0);
    const losers = items.filter((i) => i.deltaCents < 0);
    expect(gainers).toHaveLength(10);
    expect(losers).toHaveLength(10);

    // Top gainer should be Gainer 12 (+120%) and 10th should be Gainer 3 (+30%)
    expect(gainers[0].name).toBe("Gainer 12");
    expect(gainers[0].deltaPercent).toBe(120);
    expect(gainers[9].name).toBe("Gainer 3");

    // Top loser should be Loser 12 (-60%) and 10th should be Loser 3 (-15%)
    expect(losers[0].name).toBe("Loser 12");
    expect(losers[0].deltaPercent).toBe(-60);
    expect(losers[9].name).toBe("Loser 3");
  });

  it("computes card ATH and off-peak percentage", () => {
    const atPeak = calculateCardAth(10000, [
      { marketValueCents: 7000 },
      { marketValueCents: 10000 },
    ]);
    expect(atPeak).toEqual({ athCents: 10000, offPeakPercent: 0, atAth: true });

    const offPeak = calculateCardAth(8000, [
      { marketValueCents: 10000 },
      { marketValueCents: 8000 },
    ]);
    expect(offPeak).toEqual({ athCents: 10000, offPeakPercent: -20, atAth: false });
  });
});
