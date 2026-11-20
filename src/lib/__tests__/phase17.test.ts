import { describe, expect, it } from "vitest";
import { buildPriceTickerItems, calculateCardAth } from "../tickerAndAth";

describe("Phase 17: Price Ticker & ATH Tracking", () => {
  it("builds price ticker items sorted by most recent change", () => {
    const cards = [
      { id: "c1", name: "Sheoldred", marketValueCents: 8500 },
      { id: "c2", name: "Ohtani", marketValueCents: 19000 },
      { id: "c3", name: "Unchanged", marketValueCents: 1000 },
    ];
    const snapshots = [
      { cardId: "c1", marketValueCents: 7500, recordedAt: 1000 },
      { cardId: "c1", marketValueCents: 8500, recordedAt: 3000 },
      { cardId: "c2", marketValueCents: 20000, recordedAt: 1000 },
      { cardId: "c2", marketValueCents: 19000, recordedAt: 2000 },
      { cardId: "c3", marketValueCents: 1000, recordedAt: 1000 },
      { cardId: "c3", marketValueCents: 1000, recordedAt: 2000 },
    ];

    const items = buildPriceTickerItems(cards, snapshots);
    expect(items).toHaveLength(2);
    expect(items[0].name).toBe("Sheoldred");
    expect(items[0].deltaCents).toBe(1000);
    expect(items[1].name).toBe("Ohtani");
    expect(items[1].deltaCents).toBe(-1000);
    expect(items[1].deltaPercent).toBe(-5);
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
