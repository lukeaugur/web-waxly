import { describe, expect, it } from "vitest";
import { calculateBinderRoi, calculateTopMovers } from "@/lib/analytics";
import { calculatePortfolioSummary } from "@/lib/portfolio";
import { computeSetCompletion } from "@/lib/setCompletion";
import { createCardSchema } from "@/lib/validation";

describe("Phase 9: Pokémon, Set Completion & Analytics", () => {
  it("supports pokemon category in validation and portfolio summary", () => {
    const parsed = createCardSchema.safeParse({
      category: "pokemon",
      name: "Charizard",
      setName: "Base Set",
      cardNumber: "4",
      condition: "LP",
      quantity: 1,
      costBasisCents: 20000,
      marketValueCents: 35000,
    });
    expect(parsed.success).toBe(true);

    const summary = calculatePortfolioSummary([
      {
        category: "pokemon",
        quantity: 1,
        costBasisCents: 20000,
        marketValueCents: 35000,
      },
    ]);
    expect(summary.byCategory.pokemon.cardCount).toBe(1);
    expect(summary.byCategory.pokemon.gainLossCents).toBe(15000);
  });

  it("computes MTG set completion percentage and missing card cost", () => {
    const setCards = [
      { name: "Black Lotus", cardNumber: "232", usdCents: 1000000, imageUrl: null },
      { name: "Sol Ring", cardNumber: "270", usdCents: 5000, imageUrl: null },
      { name: "Ancestral Recall", cardNumber: "47", usdCents: 400000, imageUrl: null },
      { name: "Lightning Bolt", cardNumber: "161", usdCents: 2500, imageUrl: null },
    ];
    const owned = [
      { name: "Sol Ring", cardNumber: "270" },
      { name: "Lightning Bolt", cardNumber: "" },
    ];

    const report = computeSetCompletion("Alpha", "lea", setCards, owned);
    expect(report.totalCards).toBe(4);
    expect(report.ownedCount).toBe(2);
    expect(report.completionPercent).toBe(50);
    expect(report.estimatedMissingCostCents).toBe(1400000);
    expect(report.missingCards.map((c) => c.name)).toEqual([
      "Black Lotus",
      "Ancestral Recall",
    ]);
  });

  it("calculates top movers and binder ROI", () => {
    const now = Date.parse("2026-11-19T12:00:00Z");
    const dayAgo = now - 5 * 86_400_000;

    const cards = [
      { id: "c1", name: "Sheoldred", setName: "DMU", marketValueCents: 9000 },
      { id: "c2", name: "Ragavan", setName: "MH2", marketValueCents: 4000 },
    ];
    const snapshots = [
      { cardId: "c1", marketValueCents: 7000, recordedAt: dayAgo },
      { cardId: "c1", marketValueCents: 9000, recordedAt: now },
      { cardId: "c2", marketValueCents: 5000, recordedAt: dayAgo },
      { cardId: "c2", marketValueCents: 4000, recordedAt: now },
    ];

    const movers = calculateTopMovers(cards, snapshots, 30, now);
    expect(movers.gainers).toHaveLength(1);
    expect(movers.gainers[0].cardId).toBe("c1");
    expect(movers.gainers[0].deltaCents).toBe(2000);
    expect(movers.losers).toHaveLength(1);
    expect(movers.losers[0].cardId).toBe("c2");
    expect(movers.losers[0].deltaCents).toBe(-1000);

    const roi = calculateBinderRoi(
      [
        { collectionId: "b1", quantity: 2, costBasisCents: 1000, marketValueCents: 1500 },
        { collectionId: null, quantity: 1, costBasisCents: 500, marketValueCents: 400 },
      ],
      [{ id: "b1", name: "Vault" }]
    );
    expect(roi[0].name).toBe("Vault");
    expect(roi[0].roiPercent).toBe(50);
    expect(roi[1].name).toBe("Unassigned");
    expect(roi[1].gainLossCents).toBe(-100);
  });
});
