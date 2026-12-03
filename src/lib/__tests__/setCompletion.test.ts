import { describe, expect, it } from "vitest";
import type { CardRow } from "@/db/schema";
import { createDb } from "@/db";
import {
  computeSetCompletion,
  deleteMasterSet,
  listMasterSets,
  saveMasterSet,
  summarizeOwnedSets,
} from "../setCompletion";

function makeCard(overrides: Partial<CardRow> = {}): CardRow {
  return {
    id: "c1",
    userId: "test-user",
    collectionId: null,
    category: "mtg",
    name: "Llanowar Elves",
    setName: "Foundations",
    cardNumber: "10",
    year: 2024,
    condition: "NM",
    quantity: 1,
    costBasisCents: 100,
    marketValueCents: 200,
    status: "vaulted",
    attributes: "{}",
    imageUrl: null,
    gradeCompany: null,
    gradeValue: null,
    certNumber: null,
    buyThesis: null,
    notes: "",
    priceLocked: false,
    priceConfidence: null,
    priceSampleCount: 0,
    athCents: 0,
    prev30dCents: 0,
    lastPriceSyncAt: null,
    lastPriceSyncStatus: null,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe("setCompletion", () => {
  it("persists, lists, and deletes tracked master sets in app_settings", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      const { set } = saveMasterSet(db, {
        category: "mtg",
        setName: "Foundations",
        setCode: "fdn",
        targetCardCount: 250,
      });

      expect(listMasterSets(db)).toHaveLength(1);
      expect(listMasterSets(db)[0].setName).toBe("Foundations");

      deleteMasterSet(db, set.id);
      expect(listMasterSets(db)).toHaveLength(0);
    } finally {
      sqlite.close();
    }
  });

  it("computes completion, missing cards, and estimated cost from checklist and count-only sets", () => {
    const cards: CardRow[] = [
      makeCard({ id: "1", name: "Llanowar Elves", cardNumber: "1", marketValueCents: 200 }),
      makeCard({ id: "2", name: "Sold Card", cardNumber: "2", status: "sold", marketValueCents: 999 }),
      makeCard({ id: "3", name: "Authority of the Consuls", cardNumber: "3", status: "wanted", marketValueCents: 400 }),
    ];

    const checklistResult = computeSetCompletion(
      {
        id: "s1",
        category: "mtg",
        setName: "Foundations",
        targetCardCount: 3,
        checklist: [
          { number: "1", name: "Llanowar Elves", estimatedCents: 200 },
          { number: "2", name: "Day of Judgment", estimatedCents: 500 },
          { number: "3", name: "Authority of the Consuls", estimatedCents: 400 },
        ],
        updatedAt: 1000,
      },
      cards
    );

    expect(checklistResult.ownedCount).toBe(1);
    expect(checklistResult.missingCount).toBe(2);
    expect(checklistResult.completionPercent).toBe(33);
    expect(checklistResult.estimatedCostToCompleteCents).toBe(900);
    expect(checklistResult.missingCards.map((c) => c.name)).toEqual([
      "Day of Judgment",
      "Authority of the Consuls",
    ]);

    const countOnlyResult = computeSetCompletion(
      {
        id: "s2",
        category: "mtg",
        setName: "Foundations",
        targetCardCount: 4,
        updatedAt: 1000,
      },
      cards
    );

    expect(countOnlyResult.ownedCount).toBe(1);
    expect(countOnlyResult.missingCount).toBe(3);
    expect(countOnlyResult.completionPercent).toBe(25);
    expect(countOnlyResult.estimatedCostToCompleteCents).toBe(600);
  });

  it("summarizes distinct active sets from owned cards", () => {
    const summary = summarizeOwnedSets([
      makeCard({ id: "1", setName: "Foundations", cardNumber: "1", quantity: 2 }),
      makeCard({ id: "2", setName: "Foundations", cardNumber: "2", quantity: 1 }),
      makeCard({ id: "3", setName: "Foundations", cardNumber: "3", status: "sold" }),
    ]);

    expect(summary).toHaveLength(1);
    expect(summary[0].uniqueCount).toBe(2);
    expect(summary[0].totalQty).toBe(3);
  });
});
