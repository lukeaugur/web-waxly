import { z } from "zod";
import {
  BUILT_IN_CATEGORY_CATALOG,
  CATEGORIES,
  CATEGORY_GROUP_LABELS,
  CATEGORY_LABELS,
  getCategoryLabel,
  isSportsCategory,
  isTcgCategory,
  parseCustomCategoriesSetting,
  parseEnabledCategoriesSetting,
  slugifyCategoryLabel,
  UNIVERSAL_SET_TYPES,
  type BuiltInCategoryId,
  type CardCategory,
  type CategoryGroup,
  type CategoryMeta,
  type CustomCategoryDef,
  type UniversalSetType,
} from "./cardConstants";

export {
  BUILT_IN_CATEGORY_CATALOG,
  CATEGORIES,
  CATEGORY_GROUP_LABELS,
  CATEGORY_LABELS,
  getCategoryLabel,
  isSportsCategory,
  isTcgCategory,
  parseCustomCategoriesSetting,
  parseEnabledCategoriesSetting,
  slugifyCategoryLabel,
  UNIVERSAL_SET_TYPES,
  type BuiltInCategoryId,
  type CardCategory,
  type CategoryGroup,
  type CategoryMeta,
  type CustomCategoryDef,
  type UniversalSetType,
};

export const categorySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, "Category must be a lowercase slug (a-z, 0-9, _, -)");

export const customCategoryDefSchema = z.object({
  id: categorySlugSchema,
  label: z.string().trim().min(1).max(50),
  group: z.enum(["tcg", "sports", "entertainment"]).default("tcg"),
});

export function resolveActiveCategories(params: {
  enabledCategoriesRaw?: string | null;
  ownedCategories?: readonly string[];
}): { activeCategories: string[]; needsOnboarding: boolean } {
  const configured = parseEnabledCategoriesSetting(params.enabledCategoriesRaw);
  const owned = Array.from(
    new Set((params.ownedCategories ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean))
  );

  if (configured.length === 0 && owned.length === 0) {
    return { activeCategories: [], needsOnboarding: true };
  }

  const merged = Array.from(new Set([...configured, ...owned]));
  return { activeCategories: merged, needsOnboarding: false };
}
