import { z } from "zod";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  categorySlugSchema,
  type CardCategory,
} from "./categories";

export { CATEGORIES, CATEGORY_LABELS, categorySlugSchema, type CardCategory };

export const CONDITIONS = ["NM", "LP", "MP", "HP", "DMG", "GRADED"] as const;
export type CardCondition = (typeof CONDITIONS)[number];

export const CARD_STATUSES = ["vaulted", "for_trade", "listed", "sold", "wanted"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

export const COST_BASIS_SOURCES = ["manual", "estimated", "pulled", "unknown"] as const;
export type CostBasisSource = (typeof COST_BASIS_SOURCES)[number];

/** Resolves effective costBasisSource when creating or updating a card. */
export function resolveCostBasisSource(
  costBasisCents: number,
  explicit?: CostBasisSource
): CostBasisSource {
  if (explicit) return explicit;
  return costBasisCents > 0 ? "manual" : "unknown";
}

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

export const mtgAttributesSchema = z
  .object({
    finish: z.enum(["nonfoil", "foil", "etched"]).optional(),
    language: z.string().trim().min(1).optional(),
    imageUrl: z.string().trim().max(1000).optional(),
    liquidityTier: z.enum(["liquid", "moderate", "illiquid"]).optional(),
    buyThesis: z.enum(BUY_THESES).optional(),
  })
  .strict();

export const sportsAttributesSchema = z
  .object({
    player: z.string().trim().min(1).optional(),
    team: z.string().trim().min(1).optional(),
    parallel: z.string().trim().min(1).optional(),
    isRookie: z.boolean().optional(),
    serialNumber: z.string().trim().min(1).optional(),
    gradeCompany: z.string().trim().min(1).optional(),
    gradeValue: z.string().trim().min(1).optional(),
    certNumber: z.string().trim().max(40).optional(),
    imageUrl: z.string().trim().max(1000).optional(),
    liquidityTier: z.enum(["liquid", "moderate", "illiquid"]).optional(),
    buyThesis: z.enum(BUY_THESES).optional(),
  })
  .strict();

export type MtgAttributes = z.infer<typeof mtgAttributesSchema>;
export type SportsAttributes = z.infer<typeof sportsAttributesSchema>;
export type CardAttributes = MtgAttributes | SportsAttributes;

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1, "Collection name is required").max(120),
  type: z.enum(COLLECTION_TYPES).default("binder"),
  description: z.string().trim().max(500).default(""),
});

export const createCardSchema = z.object({
  collectionId: z.string().trim().min(1).nullable().optional(),
  category: categorySlugSchema,
  name: z.string().trim().min(1, "Card name is required").max(200),
  setName: z.string().trim().max(160).default(""),
  cardNumber: z.string().trim().max(40).default(""),
  year: z.number().int().min(1860).max(2100).nullable().optional(),
  condition: z.enum(CONDITIONS).default("NM"),
  status: z.enum(CARD_STATUSES).default("vaulted"),
  quantity: z.number().int().min(1).max(100000).default(1),
  costBasisCents: z.number().int().min(0).default(0),
  costBasisSource: z.enum(COST_BASIS_SOURCES).optional(),
  marketValueCents: z.number().int().min(0).default(0),
  listedPriceCents: z.number().int().min(0).default(0),
  priceLocked: z.boolean().default(false),
  attributes: z.union([mtgAttributesSchema, sportsAttributesSchema]).default({}),
  notes: z.string().trim().max(1000).default(""),
});

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
export type CreateCardInput = z.infer<typeof createCardSchema>;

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
  "thecardapi_api_key",
  "tradingcardapi_api_key",
  "justtcg_api_key",
  "compsniper_api_key",
  "gemrate_api_key",
  "gemini_api_key",
  "openai_api_key",
  "vision_ai_provider",
  "vision_ai_api_key",
  "vision_ai_model",
  "vision_ai_base_url",
  "thecardapi_platform",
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

export const updateSettingsSchema = z
  .object({
    thecardapi_api_key: z.string().trim().max(300).optional(),
    tradingcardapi_api_key: z.string().trim().max(300).optional(),
    justtcg_api_key: z.string().trim().max(300).optional(),
    compsniper_api_key: z.string().trim().max(300).optional(),
    gemrate_api_key: z.string().trim().max(300).optional(),
    gemini_api_key: z.string().trim().max(300).optional(),
    openai_api_key: z.string().trim().max(300).optional(),
    vision_ai_provider: z
      .enum([
        "none",
        "gemini",
        "openai",
        "anthropic",
        "xai",
        "openrouter",
        "groq",
        "mistral",
        "ollama",
      ])
      .optional(),
    vision_ai_api_key: z.string().trim().max(300).optional(),
    vision_ai_model: z.string().trim().max(150).optional(),
    vision_ai_base_url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || /^https?:\/\/.+/i.test(v), "Enter a valid http(s) URL")
      .optional(),
    thecardapi_platform: z.enum(["all", "ebay", "tcgplayer"]).optional(),
    auto_price_snapshot: z.enum(["true", "false"]).optional(),
    daily_price_sync_enabled: z.enum(["true", "false"]).optional(),
    notify_weekly_digest_enabled: z.enum(["true", "false"]).optional(),
    notify_hygiene_alerts_enabled: z.enum(["true", "false"]).optional(),
    notify_ath_alerts_enabled: z.enum(["true", "false"]).optional(),
    notify_min_card_value_dollars: z
      .string()
      .trim()
      .regex(/^\d{1,4}$/, "Enter a whole dollar minimum (0-1000)")
      .refine((v) => {
        const n = Number.parseInt(v, 10);
        return n >= 0 && n <= 1000;
      }, "Minimum card value must be between $0 and $1000")
      .optional(),
    notify_price_pop_percent: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/, "Enter a pop threshold percentage (e.g. 25)")
      .refine((v) => {
        const n = Number.parseInt(v, 10);
        return n >= 1 && n <= 500;
      }, "Pop threshold must be between 1% and 500%")
      .optional(),
    notify_price_drop_percent: z
      .string()
      .trim()
      .regex(/^\d{1,2}$/, "Enter a drop threshold percentage (e.g. 15)")
      .refine((v) => {
        const n = Number.parseInt(v, 10);
        return n >= 1 && n <= 99;
      }, "Drop threshold must be between 1% and 99%")
      .optional(),
    notify_stale_days: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/, "Enter stale sync days (e.g. 30)")
      .refine((v) => {
        const n = Number.parseInt(v, 10);
        return n >= 1 && n <= 365;
      }, "Stale sync days must be between 1 and 365")
      .optional(),
    enabled_categories: z.string().trim().max(4000).optional(),
    custom_categories: z.string().trim().max(8000).optional(),
    notify_discord_webhook_url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || /^https?:\/\/.+/i.test(v), "Enter a valid http(s) URL")
      .optional(),
    notify_ntfy_topic_url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || /^https?:\/\/.+/i.test(v), "Enter a valid http(s) URL")
      .optional(),
    notify_pushover_user_key: z.string().trim().max(150).optional(),
    notify_pushover_api_token: z.string().trim().max(150).optional(),
  })
  .strict();

export const NOTIFICATION_TYPES = [
  "weekly_digest",
  "price_pop",
  "price_drop",
  "ath_reached",
  "stale_sync",
  "missing_valuation",
  "want_target_hit",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const patchNotificationsSchema = z.object({
  action: z.enum([
    "read",
    "unread",
    "save",
    "unsave",
    "delete",
    "restore",
    "purge",
    "purge_deleted",
    "read_all",
  ]),
  notificationIds: z.array(z.string().trim().min(1)).max(500).optional(),
});

export const testApiKeySchema = z.object({
  provider: z.enum(["thecardapi", "tradingcardapi", "justtcg"]),
  apiKey: z.string().trim().max(300).optional(),
});

export const bulkCardsSchema = z.object({
  cardIds: z.array(z.string().trim().min(1)).min(1, "Select at least one card").max(500),
  action: z.enum(["edit", "move", "condition", "status", "sync", "delete"]),
  collectionId: z.string().trim().min(1).nullable().optional(),
  condition: z.enum(CONDITIONS).optional(),
  status: z.enum(CARD_STATUSES).optional(),
});

export const sellCardSchema = z.object({
  quantity: z.number().int().min(1).max(100000),
  salePriceCents: z.number().int().min(0),
  feesCents: z.number().int().min(0).default(0),
  shippingCents: z.number().int().min(0).default(0),
  platform: z.string().trim().max(80).default(""),
  notes: z.string().trim().max(500).default(""),
  soldAt: z.number().int().positive().optional(),
});

export interface CardAttributeFields {
  finish?: string;
  player?: string;
  team?: string;
  parallel?: string;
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
    ...(fields.isRookie ? { isRookie: true } : {}),
    ...(fields.gradeCompany?.trim() ? { gradeCompany: fields.gradeCompany.trim() } : {}),
    ...(fields.gradeValue?.trim() ? { gradeValue: fields.gradeValue.trim() } : {}),
    ...(fields.certNumber?.trim() ? { certNumber: fields.certNumber.trim() } : {}),
    ...shared,
  };
}

/** Extracts promoted indexed SQL columns from an attributes object or JSON string. */
export function extractPromotedCardColumns(
  attributes: Record<string, unknown> | string | undefined | null
): {
  imageUrl: string | null;
  gradeCompany: string | null;
  gradeValue: string | null;
  certNumber: string | null;
  buyThesis: string | null;
} {
  const obj =
    typeof attributes === "string"
      ? parseCardAttributes(attributes)
      : attributes ?? {};
  const strOrNull = (val: unknown): string | null =>
    typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
  return {
    imageUrl: strOrNull(obj.imageUrl),
    gradeCompany: strOrNull(obj.gradeCompany),
    gradeValue: strOrNull(obj.gradeValue),
    certNumber: strOrNull(obj.certNumber),
    buyThesis: strOrNull(obj.buyThesis),
  };
}

export const createMcpTokenSchema = z.object({
  name: z.string().trim().min(1, "Token name is required").max(80),
  scope: z.enum(["read", "write"]).default("read"),
});

export const revokeMcpTokenSchema = z.object({
  id: z.string().trim().min(1, "Token ID is required"),
});

