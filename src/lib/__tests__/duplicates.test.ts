import { describe, expect, it } from "vitest";
import { findMatchingCard } from "../duplicates";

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
});
