import { describe, expect, it } from "vitest";
import {
  BUILT_IN_CATEGORY_CATALOG,
  CATEGORIES,
  getCategoryLabel,
  parseCustomCategoriesSetting,
  parseEnabledCategoriesSetting,
  resolveActiveCategories,
  slugifyCategoryLabel,
} from "../categories";

describe("categories registry", () => {
  it("provides at least 20 built-in physical card categories across tcg, sports, and entertainment", () => {
    expect(BUILT_IN_CATEGORY_CATALOG.length).toBeGreaterThanOrEqual(20);
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(20);
    expect(getCategoryLabel("marvel")).toBe("Marvel");
    expect(getCategoryLabel("one_piece")).toBe("One Piece");
  });

  it("slugifies and resolves custom category labels", () => {
    const id = slugifyCategoryLabel("Sorcery: Contested Realm");
    expect(id).toBe("sorcery_contested_realm");
    expect(
      getCategoryLabel(id, [{ id, label: "Sorcery: Contested Realm", group: "tcg" }])
    ).toBe("Sorcery: Contested Realm");
    expect(getCategoryLabel("garbage_pail_kids")).toBe("Garbage Pail Kids");
  });

  it("parses enabled & custom category settings safely and detects first-run onboarding", () => {
    expect(resolveActiveCategories({ enabledCategoriesRaw: "", ownedCategories: [] })).toEqual({
      activeCategories: [],
      needsOnboarding: true,
    });

    expect(
      resolveActiveCategories({
        enabledCategoriesRaw: "",
        ownedCategories: ["baseball", "marvel"],
      })
    ).toEqual({
      activeCategories: ["baseball", "marvel"],
      needsOnboarding: false,
    });

    expect(parseEnabledCategoriesSetting('["mtg","BAD!","mtg","pokemon"]')).toEqual([
      "mtg",
      "pokemon",
    ]);
    expect(
      parseCustomCategoriesSetting('[{"id":"sorcery","label":"Sorcery","group":"tcg"}]')
    ).toEqual([{ id: "sorcery", label: "Sorcery", group: "tcg" }]);
  });
});
