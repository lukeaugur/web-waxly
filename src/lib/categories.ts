import { z } from "zod";

export type CategoryGroup = "tcg" | "sports" | "entertainment";

export interface CategoryMeta {
  id: string;
  label: string;
  group: CategoryGroup;
  description: string;
}

export const CATEGORY_GROUP_LABELS: Record<CategoryGroup, string> = {
  tcg: "Trading Card Games (TCG)",
  sports: "Sports Cards",
  entertainment: "Entertainment & Non-Sport",
};

/** Top 20 physical card collector categories across TCG, Sports, and Entertainment. */
export const BUILT_IN_CATEGORY_CATALOG: readonly CategoryMeta[] = [
  // TCGs (10)
  { id: "mtg", label: "MTG", group: "tcg", description: "Magic: The Gathering" },
  { id: "pokemon", label: "Pokémon", group: "tcg", description: "Pokémon Trading Card Game" },
  { id: "yugioh", label: "Yu-Gi-Oh!", group: "tcg", description: "Yu-Gi-Oh! Official Card Game" },
  { id: "one_piece", label: "One Piece", group: "tcg", description: "One Piece Card Game" },
  { id: "lorcana", label: "Disney Lorcana", group: "tcg", description: "Disney Lorcana TCG" },
  { id: "fab", label: "Flesh and Blood", group: "tcg", description: "Flesh and Blood TCG" },
  {
    id: "star_wars_unlimited",
    label: "Star Wars: Unlimited",
    group: "tcg",
    description: "Star Wars: Unlimited TCG",
  },
  { id: "digimon", label: "Digimon", group: "tcg", description: "Digimon Card Game" },
  { id: "dragon_ball", label: "Dragon Ball Super", group: "tcg", description: "Dragon Ball Super Card Game" },
  { id: "weiss_schwarz", label: "Weiß Schwarz", group: "tcg", description: "Weiß Schwarz TCG" },

  // Sports (8)
  { id: "baseball", label: "Baseball", group: "sports", description: "MLB, Bowman, Topps & Vintage" },
  { id: "basketball", label: "Basketball", group: "sports", description: "NBA, WNBA, Panini Prizm & Topps" },
  { id: "football", label: "Football", group: "sports", description: "NFL, Collegiate, Panini & Topps" },
  { id: "hockey", label: "Hockey", group: "sports", description: "NHL, Upper Deck & Young Guns" },
  { id: "soccer", label: "Soccer", group: "sports", description: "FIFA, UEFA, Topps Chrome & Prizm" },
  { id: "f1_racing", label: "Racing / F1", group: "sports", description: "Formula 1, NASCAR & Motorsports" },
  { id: "golf", label: "Golf", group: "sports", description: "PGA, Upper Deck SP Authentic" },
  {
    id: "combat_sports",
    label: "UFC / MMA & Wrestling",
    group: "sports",
    description: "UFC, WWE, Topps Chrome & Prizm",
  },

  // Entertainment & Non-Sport (2)
  {
    id: "marvel",
    label: "Marvel",
    group: "entertainment",
    description: "Marvel Masterpieces, Chrome & Upper Deck",
  },
  {
    id: "non_sport",
    label: "Non-Sport & Pop Culture",
    group: "entertainment",
    description: "Star Wars, Garbage Pail Kids, Film & TV",
  },
] as const;

export const CATEGORIES = [
  "mtg",
  "pokemon",
  "yugioh",
  "one_piece",
  "lorcana",
  "fab",
  "star_wars_unlimited",
  "digimon",
  "dragon_ball",
  "weiss_schwarz",
  "baseball",
  "basketball",
  "football",
  "hockey",
  "soccer",
  "f1_racing",
  "golf",
  "combat_sports",
  "marvel",
  "non_sport",
] as const;

export type BuiltInCategoryId = (typeof CATEGORIES)[number];
export type CardCategory = string;

export const categorySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, "Category must be a lowercase slug (a-z, 0-9, _, -)");

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  BUILT_IN_CATEGORY_CATALOG.map((item) => [item.id, item.label])
);

export const customCategoryDefSchema = z.object({
  id: categorySlugSchema,
  label: z.string().trim().min(1).max(50),
  group: z.enum(["tcg", "sports", "entertainment"]).default("tcg"),
});

export type CustomCategoryDef = z.infer<typeof customCategoryDefSchema>;

export function slugifyCategoryLabel(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return slug || "custom_cards";
}

export function getCategoryLabel(
  category: string,
  customCategories: readonly CustomCategoryDef[] = []
): string {
  if (CATEGORY_LABELS[category]) return CATEGORY_LABELS[category];
  const custom = customCategories.find((c) => c.id === category);
  if (custom) return custom.label;
  return category
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function parseEnabledCategoriesSetting(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      const check = categorySlugSchema.safeParse(item);
      if (check.success && !seen.has(check.data)) {
        seen.add(check.data);
        result.push(check.data);
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function parseCustomCategoriesSetting(raw: string | null | undefined): CustomCategoryDef[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: CustomCategoryDef[] = [];
    for (const item of parsed) {
      const check = customCategoryDefSchema.safeParse(item);
      if (check.success && !seen.has(check.data.id)) {
        seen.add(check.data.id);
        result.push(check.data);
      }
    }
    return result;
  } catch {
    return [];
  }
}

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

export function isSportsCategory(category: string): boolean {
  const builtIn = BUILT_IN_CATEGORY_CATALOG.find((c) => c.id === category);
  if (builtIn) return builtIn.group === "sports";
  return false;
}

export function isTcgCategory(category: string): boolean {
  const builtIn = BUILT_IN_CATEGORY_CATALOG.find((c) => c.id === category);
  if (builtIn) return builtIn.group === "tcg";
  return false;
}

export const UNIVERSAL_SET_TYPES = [
  "flagship",
  "expansion",
  "promo",
  "subset",
  "box_set",
  "custom",
] as const;

export type UniversalSetType = (typeof UNIVERSAL_SET_TYPES)[number];
