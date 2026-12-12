import { describe, expect, it } from "vitest";
import { calculateTopMovers } from "../analytics";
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
  });

  it("skips $0 baseline snapshots in top movers", () => {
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
  });
});
