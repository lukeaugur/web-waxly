import { describe, expect, it } from "vitest";
import {
  bulkCardsSchema,
  createCardSchema,
  createCollectionSchema,
  sellCardSchema,
} from "../validation";

describe("validation schemas", () => {
  it("validates a minimal MTG card with defaults", () => {
    const parsed = createCardSchema.parse({
      category: "mtg",
      name: "Lightning Bolt",
    });

    expect(parsed.condition).toBe("NM");
    expect(parsed.quantity).toBe(1);
    expect(parsed.costBasisCents).toBe(0);
    expect(parsed.marketValueCents).toBe(0);
  });

  it("rejects out-of-range years, zero quantity, and unknown attributes", () => {
    expect(() =>
      createCardSchema.parse({
        category: "baseball",
        name: "Honus Wagner",
        year: 1700,
      })
    ).toThrow();

    expect(() =>
      createCardSchema.parse({
        category: "mtg",
        name: "Sol Ring",
        quantity: 0,
      })
    ).toThrow();

    expect(() =>
      createCardSchema.parse({
        category: "mtg",
        name: "Sol Ring",
        attributes: { unexpectedKey: true },
      })
    ).toThrow();
  });

  it("validates collection creation input", () => {
    const col = createCollectionSchema.parse({
      name: "PSA Vault",
      type: "vault",
    });
    expect(col.description).toBe("");
    expect(() => createCollectionSchema.parse({ name: "  " })).toThrow();
  });

  it("validates pokemon category cards, bulkCardsSchema, and sellCardSchema", () => {
    expect(
      createCardSchema.safeParse({
        category: "pokemon",
        name: "Charizard",
        setName: "Base Set",
        cardNumber: "4",
        condition: "LP",
        quantity: 1,
        costBasisCents: 20000,
        marketValueCents: 35000,
      }).success
    ).toBe(true);

    expect(
      bulkCardsSchema.safeParse({
        cardIds: ["c1", "c2"],
        action: "status",
        status: "for_trade",
      }).success
    ).toBe(true);

    expect(
      bulkCardsSchema.safeParse({
        cardIds: [],
        action: "delete",
      }).success
    ).toBe(false);

    expect(
      sellCardSchema.safeParse({
        quantity: 1,
        salePriceCents: 2500,
        platform: "eBay",
      }).success
    ).toBe(true);
  });
});
