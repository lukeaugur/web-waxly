import { describe, expect, it } from "vitest";
import { calculateBinderRoi, calculateTopMovers } from "../analytics";
import { calculatePortfolioSummary } from "../portfolio";

describe("Portfolio analytics & movers", () => {
  it("breaks down pokemon category in portfolio summary", () => {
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

  it("skips $0 baseline snapshots in top movers and excludes unknown cost basis in binder ROI", () => {
    const now = Date.parse("2026-11-19T12:00:00Z");
    const dayAgo = now - 5 * 86_400_000;

    const movers = calculateTopMovers(
      [{ id: "c-new", name: "Newly Priced", setName: "Set", marketValueCents: 5000 }],
      [
        { cardId: "c-new", marketValueCents: 0, recordedAt: dayAgo },
        { cardId: "c-new", marketValueCents: 5000, recordedAt: now },
      ],
      30,
      now
    );
    expect(movers.gainers).toHaveLength(0);

    const roi = calculateBinderRoi(
      [
        {
          collectionId: "b1",
          quantity: 1,
          costBasisCents: 1000,
          costBasisSource: "manual",
          marketValueCents: 1500,
        },
        {
          collectionId: "b1",
          quantity: 1,
          costBasisCents: 0,
          costBasisSource: "unknown",
          marketValueCents: 5000,
        },
      ],
      [{ id: "b1", name: "Vault" }]
    );
    expect(roi[0].marketValueCents).toBe(6500);
    expect(roi[0].gainLossCents).toBe(500);
    expect(roi[0].roiPercent).toBe(50);
  });
});
