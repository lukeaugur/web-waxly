import { z } from "zod";
import {
  BUY_THESES,
  BUY_THESIS_LABELS,
  buildCardAttributes,
  CARD_STATUSES,
  CARD_STATUS_LABELS,
  CATEGORIES,
  CATEGORY_LABELS,
  COLLECTION_TYPES,
  CONDITIONS,
  COST_BASIS_SOURCES,
  isOwnedCardStatus,
  NON_OWNED_STATUSES,
  parseCardAttributes,
  SETTING_KEYS,
  type BuyThesis,
  type CardAttributeFields,
  type CardCategory,
  type CardCondition,
  type CardStatus,
  type CollectionType,
  type CostBasisSource,
  type SettingKey,
} from "./cardConstants";
import { categorySlugSchema } from "./categories";

export {
  BUY_THESES,
  BUY_THESIS_LABELS,
  buildCardAttributes,
  CARD_STATUSES,
  CARD_STATUS_LABELS,
  CATEGORIES,
  CATEGORY_LABELS,
  categorySlugSchema,
  COLLECTION_TYPES,
  CONDITIONS,
  COST_BASIS_SOURCES,
  isOwnedCardStatus,
  NON_OWNED_STATUSES,
  parseCardAttributes,
  SETTING_KEYS,
  type BuyThesis,
  type CardAttributeFields,
  type CardCategory,
  type CardCondition,
  type CardStatus,
  type CollectionType,
  type CostBasisSource,
  type SettingKey,
};

/** Resolves effective costBasisSource when creating or updating a card. */
export function resolveCostBasisSource(
  costBasisCents: number,
  explicit?: CostBasisSource
): CostBasisSource {
  if (explicit) return explicit;
  return costBasisCents > 0 ? "manual" : "unknown";
}

export const mtgAttributesSchema = z
  .object({
    finish: z.enum(["nonfoil", "foil", "etched"]).optional(),
    language: z.string().trim().min(1).max(16).optional(),
    setCode: z.string().trim().min(1).max(32).optional(),
    externalId: z.string().trim().min(1).max(120).optional(),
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
    variation: z.string().trim().min(1).max(80).optional(),
    subset: z.string().trim().min(1).max(80).optional(),
    isRookie: z.boolean().optional(),
    serialNumber: z.string().trim().min(1).max(32).optional(),
    setCode: z.string().trim().min(1).max(32).optional(),
    externalId: z.string().trim().min(1).max(120).optional(),
    language: z.string().trim().min(1).max(16).optional(),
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

export const updateSettingsSchema = z
  .object({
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
    searxng_url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || /^https?:\/\/.+/i.test(v), "Enter a valid http(s) URL")
      .optional(),
    auto_price_snapshot: z.enum(["true", "false"]).optional(),
    daily_price_sync_enabled: z.enum(["true", "false"]).optional(),
    image_confidence_threshold: z
      .string()
      .trim()
      .regex(/^\d{2,3}$/, "Enter a confidence percentage between 50 and 100")
      .refine((v) => {
        const n = Number.parseInt(v, 10);
        return n >= 50 && n <= 100;
      }, "Image confidence threshold must be between 50% and 100%")
      .optional(),
    pricing_min_confidence: z.enum(["low", "medium", "high"]).optional(),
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
  provider: z.enum(["searxng"]),
  url: z.string().trim().max(500).optional(),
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

