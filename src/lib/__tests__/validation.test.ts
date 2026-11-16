import { describe, expect, it } from "vitest";
import { createCardSchema, createCollectionSchema } from "../validation";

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
});
