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

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  BUILT_IN_CATEGORY_CATALOG.map((item) => [item.id, item.label])
);

export interface CustomCategoryDef {
  id: string;
  label: string;
  group: CategoryGroup;
}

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

const CATEGORY_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,39}$/;

function normalizeCategorySlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return CATEGORY_SLUG_REGEX.test(normalized) ? normalized : null;
}

export function parseEnabledCategoriesSetting(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      const slug = normalizeCategorySlug(item);
      if (slug && !seen.has(slug)) {
        seen.add(slug);
        result.push(slug);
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
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const id = normalizeCategorySlug(obj.id);
      const label = typeof obj.label === "string" ? obj.label.trim() : "";
      const rawGroup = obj.group;
      const group: CategoryGroup =
        rawGroup === "sports" || rawGroup === "entertainment" || rawGroup === "tcg"
          ? rawGroup
          : "tcg";
      if (id && label.length >= 1 && label.length <= 50 && !seen.has(id)) {
        seen.add(id);
        result.push({ id, label, group });
      }
    }
    return result;
  } catch {
    return [];
  }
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

export const CONDITIONS = ["NM", "LP", "MP", "HP", "DMG", "GRADED"] as const;
export type CardCondition = (typeof CONDITIONS)[number];

export const CARD_STATUSES = ["vaulted", "for_trade", "listed", "sold", "wanted"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

export const COST_BASIS_SOURCES = ["manual", "estimated", "pulled", "unknown"] as const;
export type CostBasisSource = (typeof COST_BASIS_SOURCES)[number];

/** Statuses excluded from owned portfolio totals, cost basis, and set completion. */
export const NON_OWNED_STATUSES: readonly CardStatus[] = ["sold", "wanted"];

/** Returns true when a card status represents owned/active inventory (excludes sold & wanted). */
export function isOwnedCardStatus(status: string): boolean {
  return status !== "sold" && status !== "wanted";
}

export const CARD_STATUS_LABELS: Record<CardStatus, string> = {
  vaulted: "Vaulted",
  for_trade: "For Trade",
  listed: "Listed",
  sold: "Sold",
  wanted: "Want List",
};

export const BUY_THESES = [
  "long_term_pc",
  "playoff_hold",
  "reserve_list",
  "flip",
  "deck_play",
] as const;
export type BuyThesis = (typeof BUY_THESES)[number];

export const BUY_THESIS_LABELS: Record<BuyThesis, string> = {
  long_term_pc: "Long-Term PC",
  playoff_hold: "Playoff Hold",
  reserve_list: "Reserve List",
  flip: "Quick Flip",
  deck_play: "Deck / Play",
};

export const COLLECTION_TYPES = ["binder", "box", "vault"] as const;
export type CollectionType = (typeof COLLECTION_TYPES)[number];

export function parseCardAttributes(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export const SETTING_KEYS = [
  "gemini_api_key",
  "openai_api_key",
  "vision_ai_provider",
  "vision_ai_api_key",
  "vision_ai_model",
  "vision_ai_base_url",
  "searxng_url",
  "auto_price_snapshot",
  "daily_price_sync_enabled",
  "notify_weekly_digest_enabled",
  "notify_hygiene_alerts_enabled",
  "notify_ath_alerts_enabled",
  "notify_min_card_value_dollars",
  "notify_price_pop_percent",
  "notify_price_drop_percent",
  "notify_stale_days",
  "notify_discord_webhook_url",
  "notify_ntfy_topic_url",
  "notify_pushover_user_key",
  "notify_pushover_api_token",
  "last_price_sync_at",
  "last_price_sync_summary",
  "enabled_categories",
  "custom_categories",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

export interface CardAttributeFields {
  finish?: string;
  language?: string;
  setCode?: string;
  externalId?: string;
  player?: string;
  team?: string;
  parallel?: string;
  variation?: string;
  subset?: string;
  serialNumber?: string;
  isRookie?: boolean;
  gradeCompany?: string;
  gradeValue?: string;
  certNumber?: string;
  imageUrl?: string;
  buyThesis?: BuyThesis | "";
}

/** Builds normalized `attributes` JSON payload by card category, omitting empty fields. */
export function buildCardAttributes(
  category: CardCategory,
  fields: CardAttributeFields
): Record<string, unknown> {
  const shared: Record<string, unknown> = {
    ...(fields.setCode?.trim() ? { setCode: fields.setCode.trim() } : {}),
    ...(fields.externalId?.trim() ? { externalId: fields.externalId.trim() } : {}),
    ...(fields.language?.trim() ? { language: fields.language.trim() } : {}),
    ...(fields.imageUrl?.trim() ? { imageUrl: fields.imageUrl.trim() } : {}),
    ...(fields.buyThesis ? { buyThesis: fields.buyThesis } : {}),
  };

  if (category === "mtg" || category === "pokemon") {
    return {
      ...(fields.finish ? { finish: fields.finish } : {}),
      ...shared,
    };
  }

  return {
    ...(fields.player?.trim() ? { player: fields.player.trim() } : {}),
    ...(fields.team?.trim() ? { team: fields.team.trim() } : {}),
    ...(fields.parallel?.trim() ? { parallel: fields.parallel.trim() } : {}),
    ...(fields.variation?.trim() ? { variation: fields.variation.trim() } : {}),
    ...(fields.subset?.trim() ? { subset: fields.subset.trim() } : {}),
    ...(fields.serialNumber?.trim() ? { serialNumber: fields.serialNumber.trim() } : {}),
    ...(fields.isRookie ? { isRookie: true } : {}),
    ...(fields.gradeCompany?.trim() ? { gradeCompany: fields.gradeCompany.trim() } : {}),
    ...(fields.gradeValue?.trim() ? { gradeValue: fields.gradeValue.trim() } : {}),
    ...(fields.certNumber?.trim() ? { certNumber: fields.certNumber.trim() } : {}),
    ...shared,
  };
}

export const TRIAGE_FILTERS = [
  "missing_image",
  "unknown_cost",
  "stale_sync",
  "low_confidence",
] as const;

export type TriageFilter = (typeof TRIAGE_FILTERS)[number];

export const TRIAGE_FILTER_LABELS: Record<TriageFilter, string> = {
  missing_image: "Missing Image",
  unknown_cost: "Unknown Cost",
  stale_sync: "Stale Sync (>30d)",
  low_confidence: "Low Confidence",
};

export const STALE_SYNC_THRESHOLD_MS = 30 * 24 * 60 * 60 * 1000;

export function matchesTriageFilter(
  card: {
    imageUrl?: string | null;
    costBasisSource?: string | null;
    costBasisCents: number;
    lastPriceSyncAt?: number | null;
    priceConfidence?: string | null;
  },
  triage: string,
  nowMs = Date.now()
): boolean {
  if (!triage || triage === "all") return true;
  if (triage === "missing_image") {
    return !card.imageUrl || card.imageUrl.trim() === "";
  }
  if (triage === "unknown_cost") {
    return (
      card.costBasisSource === "unknown" ||
      (card.costBasisCents === 0 && card.costBasisSource !== "pulled")
    );
  }
  if (triage === "stale_sync") {
    return !card.lastPriceSyncAt || card.lastPriceSyncAt < nowMs - STALE_SYNC_THRESHOLD_MS;
  }
  if (triage === "low_confidence") {
    return card.priceConfidence === "low";
  }
  return true;
}
