import { describe, expect, it } from "vitest";
import type { CatalogSetRow } from "@/db/schema";
import { formatSetTypeBadge, groupCatalogSets } from "../setBrowser";

function makeSet(overrides: Partial<CatalogSetRow>): CatalogSetRow {
  return {
    id: "mtg:fdn",
    category: "mtg",
    setCode: "fdn",
    name: "Foundations",
    brand: "Wizards of the Coast",
    eraOrSeries: "Foundations",
    setType: "flagship",
    parentSetCode: "",
    isDigitalOnly: false,
    releaseYear: 2024,
    cardCount: 270,
    installed: false,
    isCustom: false,
    sourceUrl: null,
    lastSyncedAt: null,
    updatedAt: 1000,
    ...overrides,
  };
}

describe("setBrowser grouping", () => {
  it("groups sports sets by Year • Brand and TCG sets by Era/Year, newest first", () => {
    const sections = groupCatalogSets([
      makeSet({
        id: "basketball:prizm-2023",
        category: "basketball",
        setCode: "prizm-2023",
        name: "2023-24 Panini Prizm",
        brand: "Panini",
        eraOrSeries: "2023 Panini",
        releaseYear: 2023,
      }),
      makeSet({
        id: "basketball:prizm-2024",
        category: "basketball",
        setCode: "prizm-2024",
        name: "2024-25 Panini Prizm",
        brand: "Panini",
        eraOrSeries: "2024 Panini",
        releaseYear: 2024,
      }),
      makeSet({
        id: "pokemon:sv08",
        category: "pokemon",
        setCode: "sv08",
        name: "Surging Sparks",
        brand: "The Pokémon Company",
        eraOrSeries: "Scarlet & Violet",
        releaseYear: 2024,
      }),
    ]);

    expect(sections.map((s) => s.label)).toEqual([
      "2024 • Panini",
      "Scarlet & Violet",
      "2023 • Panini",
    ]);
  });

  it("nests promo/box_set/subset children under their parent set and auto-expands on matching search", () => {
    const sets = [
      makeSet({ id: "mtg:fdn", setCode: "fdn", name: "Foundations" }),
      makeSet({
        id: "mtg:pfdn",
        setCode: "pfdn",
        name: "Foundations Promos",
        setType: "promo",
        parentSetCode: "fdn",
        cardCount: 15,
      }),
      makeSet({
        id: "mtg:fdc",
        setCode: "fdc",
        name: "Foundations Commander",
        setType: "box_set",
        parentSetCode: "fdn",
        cardCount: 40,
      }),
    ];

    const defaultSections = groupCatalogSets(sets);
    expect(defaultSections).toHaveLength(1);
    expect(defaultSections[0].items).toHaveLength(1);
    expect(defaultSections[0].items[0].children.map((c) => c.setCode)).toEqual(["fdc", "pfdn"]);
    expect(defaultSections[0].items[0].autoExpandChildren).toBe(false);

    const searchSections = groupCatalogSets(sets, { searchQuery: "Promos" });
    expect(searchSections[0].items[0].autoExpandChildren).toBe(true);
    expect(formatSetTypeBadge("promo")).toBe("Promo");
    expect(formatSetTypeBadge("expansion")).toBeNull();
  });
});
