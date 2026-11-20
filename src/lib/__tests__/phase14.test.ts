import { describe, expect, it } from "vitest";
import { detectSellSignals } from "../sellSignals";
import { calculatePlatformArbitrage, filterOutlierCents } from "../thecardapi";

describe("Phase 14: Pricing accuracy, sell signals & arbitrage", () => {
  it("filters IQR outlier comps and classifies comp confidence", () => {
    // 5 normal comps around $100 + 1 $900 shill-bid outlier
    const { cleaned, outliersRemoved, confidence } = filterOutlierCents([
      9500, 9800, 10000, 10200, 10500, 90000,
    ]);
    expect(outliersRemoved).toBe(1);
    expect(cleaned).toEqual([9500, 9800, 10000, 10200, 10500]);
    expect(confidence).toBe("tight");
  });

  it("computes eBay vs TCGplayer platform arbitrage", () => {
    const arb = calculatePlatformArbitrage([
      { platform: "ebay", currency: "USD", priceCents: 12000 },
      { platform: "tcgplayer", currency: "USD", priceCents: 9500 },
    ]);

    expect(arb).not.toBeNull();
    expect(arb!.recommendedPlatform).toBe("ebay");
    expect(arb!.ebayNetCents).toBeGreaterThan(arb!.tcgplayerNetCents);
    expect(arb!.advantagePercent).toBeGreaterThan(20);
  });

  it("detects sell signals for 2x cost basis and 7D price spikes", () => {
    const now = Date.parse("2026-11-19T12:00:00Z");
    const eightDaysAgo = now - 8 * 86_400_000;

    const signals = detectSellSignals(
      [
        {
          id: "c1",
          name: "Sheoldred",
          setName: "DMU",
          quantity: 1,
          costBasisCents: 3000,
          marketValueCents: 7500,
        },
        {
          id: "c2",
          name: "Flat Card",
          setName: "Alpha",
          quantity: 1,
          costBasisCents: 5000,
          marketValueCents: 5200,
        },
      ],
      [
        { cardId: "c1", marketValueCents: 5000, recordedAt: eightDaysAgo },
        { cardId: "c1", marketValueCents: 7500, recordedAt: now },
      ],
      {},
      now
    );

    expect(signals).toHaveLength(1);
    expect(signals[0].cardId).toBe("c1");
    expect(signals[0].reasons).toContain("2.5× cost basis");
    expect(signals[0].reasons).toContain("+50% 7D spike");
  });
});
