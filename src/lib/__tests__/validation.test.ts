import { describe, expect, it } from "vitest";
import {
  buildCardAttributes,
  bulkCardsSchema,
  createCardSchema,
  createCollectionSchema,
  extractPromotedCardColumns,
  isOwnedCardStatus,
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

  it("identifies owned card statuses and builds category-specific attributes", () => {
    expect(isOwnedCardStatus("vaulted")).toBe(true);
    expect(isOwnedCardStatus("for_trade")).toBe(true);
    expect(isOwnedCardStatus("sold")).toBe(false);
    expect(isOwnedCardStatus("wanted")).toBe(false);

    expect(
      buildCardAttributes("mtg", {
        finish: "foil",
        player: "Ignored",
        imageUrl: " https://img.example/card.jpg ",
        buyThesis: "reserve_list",
      })
    ).toEqual({
      finish: "foil",
      imageUrl: "https://img.example/card.jpg",
      buyThesis: "reserve_list",
    });

    expect(
      buildCardAttributes("baseball", {
        player: " Mike Trout ",
        team: "Angels",
        parallel: "Silver",
        isRookie: true,
        gradeCompany: "PSA",
        gradeValue: "10",
        certNumber: "12345678",
      })
    ).toEqual({
      player: "Mike Trout",
      team: "Angels",
      parallel: "Silver",
      isRookie: true,
      gradeCompany: "PSA",
      gradeValue: "10",
      certNumber: "12345678",
    });

    expect(
      extractPromotedCardColumns({
        imageUrl: " https://img.example/a.jpg ",
        gradeCompany: "PSA",
        gradeValue: "10",
        certNumber: "12345678",
        buyThesis: "long_term_pc",
      })
    ).toEqual({
      imageUrl: "https://img.example/a.jpg",
      gradeCompany: "PSA",
      gradeValue: "10",
      certNumber: "12345678",
      buyThesis: "long_term_pc",
    });
    expect(extractPromotedCardColumns("{}")).toEqual({
      imageUrl: null,
      gradeCompany: null,
      gradeValue: null,
      certNumber: null,
      buyThesis: null,
    });
  });
});
