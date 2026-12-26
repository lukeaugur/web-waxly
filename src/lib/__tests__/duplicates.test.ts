import { describe, expect, it } from "vitest";
import { computeWeightedUnitCostCents, findMatchingCard } from "../duplicates";

describe("Duplicate card detection", () => {
  it("detects duplicate cards by category, name, set, number, condition, and binder", () => {
    const existing = [
      {
        id: "c1",
        collectionId: "b1",
        category: "pokemon",
        name: "Charizard",
        setName: "Base",
        cardNumber: "4",
        condition: "LP",
        quantity: 1,
      },
    ];

    expect(
      findMatchingCard(
        {
          collectionId: "b1",
          category: "pokemon",
          name: " charizard ",
          setName: "base",
          cardNumber: "4",
          condition: "LP",
        },
        existing
      )?.id
    ).toBe("c1");

    // Different condition -> not a duplicate
    expect(
      findMatchingCard(
        {
          collectionId: "b1",
          category: "pokemon",
          name: "Charizard",
          setName: "Base",
          cardNumber: "4",
          condition: "NM",
        },
        existing
      )
    ).toBeNull();
  });

  it("distinguishes finishes, parallels, grades, and cert numbers", () => {
    const existing = [
      {
        id: "slab-9",
        collectionId: "b1",
        category: "baseball",
        name: "Shohei Ohtani",
        setName: "Topps Update",
        cardNumber: "US1",
        condition: "GRADED",
        quantity: 1,
        gradeCompany: "PSA",
        gradeValue: "9",
        certNumber: "111",
      },
      {
        id: "mtg-base",
        collectionId: "b1",
        category: "mtg",
        name: "Lightning Bolt",
        setName: "M11",
        cardNumber: "149",
        condition: "NM",
        quantity: 1,
        attributes: JSON.stringify({ finish: "nonfoil" }),
      },
    ];

    expect(
      findMatchingCard(
        {
          collectionId: "b1",
          category: "baseball",
          name: "Shohei Ohtani",
          setName: "Topps Update",
          cardNumber: "US1",
          condition: "GRADED",
          gradeCompany: "PSA",
          gradeValue: "10",
          certNumber: "222",
        },
        existing
      )
    ).toBeNull();

    // Foil != nonfoil
    expect(
      findMatchingCard(
        {
          collectionId: "b1",
          category: "mtg",
          name: "Lightning Bolt",
          setName: "M11",
          cardNumber: "149",
          condition: "NM",
          attributes: { finish: "foil" },
        },
        existing
      )
    ).toBeNull();

    // Omitted finish matches explicit nonfoil
    expect(
      findMatchingCard(
        {
          collectionId: "b1",
          category: "mtg",
          name: "Lightning Bolt",
          setName: "M11",
          cardNumber: "149",
          condition: "NM",
        },
        existing
      )?.id
    ).toBe("mtg-base");
  });

  it("computes weighted average unit cost cents when merging duplicates", () => {
    expect(computeWeightedUnitCostCents(1000, 1, 5000, 1)).toBe(3000);
    expect(computeWeightedUnitCostCents(1000, 2, 4000, 1)).toBe(2000);
    expect(computeWeightedUnitCostCents(0, 1, 1500, 2)).toBe(1000);
  });
});
