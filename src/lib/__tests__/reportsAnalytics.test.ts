import { describe, expect, it } from "vitest";
import type { CardRow, SaleRow } from "@/db/schema";
import {
  buildDuplicateReport,
  buildRoiScorecards,
  buildVaultHealthAudit,
} from "../reportsAnalytics";

function makeCard(overrides: Partial<CardRow>): CardRow {
  return {
    id: "c1",
    userId: "u1",
    collectionId: "b1",
    category: "pokemon",
    name: "Pikachu",
    setName: "Base",
    cardNumber: "58",
    year: 1999,
    condition: "NM",
    status: "vaulted",
    quantity: 1,
    costBasisCents: 1000,
    costBasisSource: "manual",
    marketValueCents: 2500,
    listedPriceCents: 0,
    priceLocked: false,
    priceConfidence: "high",
    priceSampleCount: 5,
    athCents: 2500,
    prev30dCents: 2000,
    lastPriceSyncAt: Date.parse("2026-12-18T12:00:00Z"),
    lastPriceSyncStatus: "updated",
    attributes: "{}",
    gradeCompany: null,
    gradeValue: null,
    certNumber: null,
    buyThesis: "pc_hold",
    imageUrl: "https://images.example.com/p.jpg",
    notes: "",
    createdAt: Date.parse("2026-10-01T12:00:00Z"),
    updatedAt: Date.parse("2026-12-18T12:00:00Z"),
    ...overrides,
  };
}

describe("reportsAnalytics", () => {
  it("builds category, binder, and thesis ROI scorecards", () => {
    const cards = [
      makeCard({ id: "c1", category: "pokemon", collectionId: "b1", buyThesis: "flip", costBasisCents: 1000, marketValueCents: 2000 }),
      makeCard({ id: "c2", category: "mtg", collectionId: "b2", buyThesis: "pc_hold", costBasisCents: 0, costBasisSource: "unknown", marketValueCents: 5000 }),
    ];
    const sales: SaleRow[] = [
      {
        id: "s1",
        userId: "u1",
        cardId: "c3",
        cardName: "Sold Card",
        category: "pokemon",
        setName: "151",
        quantity: 1,
        costBasisCents: 1000,
        salePriceCents: 3000,
        feesCents: 300,
        shippingCents: 200,
        platform: "eBay",
        buyThesis: "flip",
        notes: "",
        soldAt: Date.parse("2026-11-01T12:00:00Z"),
      },
    ];

    const scorecards = buildRoiScorecards(cards, sales, { b1: "Main Binder", b2: "Vault" });
    const pokemon = scorecards.byCategory.find((r) => r.key === "pokemon");
    expect(pokemon).toMatchObject({ unrealizedPnlCents: 1000, unrealizedPct: 100, realizedPnlCents: 1500 });
    const mtg = scorecards.byCategory.find((r) => r.key === "mtg");
    expect(mtg).toMatchObject({ unrealizedPnlCents: 0, unrealizedPct: null });
    expect(scorecards.byThesis.find((r) => r.key === "flip")?.realizedPnlCents).toBe(1500);
  });

  it("groups duplicate card rows sorted by excess value", () => {
    const cards = [
      makeCard({ id: "c1", name: "Charizard", setName: "151", cardNumber: "199", quantity: 2, marketValueCents: 10000, collectionId: "b1" }),
      makeCard({ id: "c2", name: "Charizard", setName: "151", cardNumber: "199", quantity: 1, marketValueCents: 10000, collectionId: "b2" }),
      makeCard({ id: "c3", name: "Bulk", setName: "Base", cardNumber: "1", quantity: 1, marketValueCents: 100 }),
    ];

    const dupes = buildDuplicateReport(cards, { b1: "Main Binder", b2: "Trade Box" });
    expect(dupes).toHaveLength(1);
    expect(dupes[0]).toMatchObject({
      name: "Charizard",
      totalQuantity: 3,
      rowCount: 2,
      excessValueCents: 20000,
      locations: ["Main Binder", "Trade Box"],
    });
  });

  it("separates distinct variants and grades in duplicate report while grouping across binders", () => {
    const cards = [
      makeCard({
        id: "c-raw",
        name: "Charizard",
        setName: "151",
        cardNumber: "199",
        condition: "NM",
        marketValueCents: 10000,
        collectionId: "b1",
        attributes: JSON.stringify({ finish: "nonfoil" }),
      }),
      makeCard({
        id: "c-foil",
        name: "Charizard",
        setName: "151",
        cardNumber: "199",
        condition: "NM",
        marketValueCents: 15000,
        collectionId: "b1",
        attributes: JSON.stringify({ finish: "foil" }),
      }),
      makeCard({
        id: "c-psa10",
        name: "Charizard",
        setName: "151",
        cardNumber: "199",
        condition: "GRADED",
        gradeCompany: "PSA",
        gradeValue: "10",
        marketValueCents: 50000,
        collectionId: "b2",
      }),
      makeCard({
        id: "c-raw-b2",
        name: "Charizard",
        setName: "151",
        cardNumber: "199",
        condition: "NM",
        marketValueCents: 10000,
        collectionId: "b2",
      }),
    ];

    const dupes = buildDuplicateReport(cards, { b1: "Main Binder", b2: "Trade Box" });
    expect(dupes).toHaveLength(1);
    expect(dupes[0]).toMatchObject({
      name: "Charizard",
      totalQuantity: 2,
      rowCount: 2,
      unitMarketValueCents: 10000,
      excessValueCents: 10000,
      locations: ["Main Binder", "Trade Box"],
    });
  });

  it("audits vault health issues and counts accurately", () => {
    const now = Date.parse("2026-12-19T12:00:00Z");
    const cards = [
      makeCard({
        id: "bad-1",
        imageUrl: null,
        costBasisCents: 0,
        costBasisSource: "unknown",
        marketValueCents: 0,
        lastPriceSyncAt: now - 45 * 86_400_000,
      }),
      makeCard({ id: "good-1" }),
    ];

    const audit = buildVaultHealthAudit(cards, { staleDays: 30, nowMs: now });
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].issues).toEqual([
      "missing_image",
      "unknown_cost",
      "zero_market",
      "stale_sync",
    ]);
    expect(audit.counts).toEqual({
      missing_image: 1,
      unknown_cost: 1,
      zero_market: 1,
      stale_sync: 1,
    });
  });
});
