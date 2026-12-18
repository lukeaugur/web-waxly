import { relations, sql } from "drizzle-orm";
import {
  blob,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)]
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)]
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const collections = sqliteTable(
  "collections",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type", { enum: ["binder", "box", "vault"] })
      .notNull()
      .default("binder"),
    description: text("description").notNull().default(""),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
  },
  (table) => [index("collections_user_idx").on(table.userId)]
);

export const cards = sqliteTable(
  "cards",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    collectionId: text("collection_id").references(() => collections.id, {
      onDelete: "set null",
    }),
    category: text("category").notNull(),
    name: text("name").notNull(),
    setName: text("set_name").notNull().default(""),
    cardNumber: text("card_number").notNull().default(""),
    year: integer("year"),
    condition: text("condition", {
      enum: ["NM", "LP", "MP", "HP", "DMG", "GRADED"],
    })
      .notNull()
      .default("NM"),
    status: text("status", {
      enum: ["vaulted", "for_trade", "listed", "sold", "wanted"],
    })
      .notNull()
      .default("vaulted"),
    quantity: integer("quantity").notNull().default(1),
    costBasisCents: integer("cost_basis_cents").notNull().default(0),
    costBasisSource: text("cost_basis_source", {
      enum: ["manual", "estimated", "pulled", "unknown"],
    })
      .notNull()
      .default("unknown"),
    marketValueCents: integer("market_value_cents").notNull().default(0),
    listedPriceCents: integer("listed_price_cents").notNull().default(0),
    priceLocked: integer("price_locked", { mode: "boolean" }).notNull().default(false),
    priceConfidence: text("price_confidence", { enum: ["high", "medium", "low"] }),
    priceSampleCount: integer("price_sample_count").notNull().default(0),
    athCents: integer("ath_cents").notNull().default(0),
    prev30dCents: integer("prev_30d_cents").notNull().default(0),
    lastPriceSyncAt: integer("last_price_sync_at", { mode: "number" }),
    lastPriceSyncStatus: text("last_price_sync_status", {
      enum: ["updated", "preserved", "no_data", "error"],
    }),
    attributes: text("attributes").notNull().default("{}"),
    imageUrl: text("image_url"),
    gradeCompany: text("grade_company"),
    gradeValue: text("grade_value"),
    certNumber: text("cert_number"),
    buyThesis: text("buy_thesis"),
    notes: text("notes").notNull().default(""),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("cards_user_idx").on(table.userId),
    index("cards_category_idx").on(table.category),
    index("cards_collection_idx").on(table.collectionId),
    index("cards_updated_idx").on(table.updatedAt),
    index("cards_status_idx").on(table.status),
    index("cards_user_status_updated_idx").on(table.userId, table.status, table.updatedAt),
    index("cards_user_cat_idx").on(table.userId, table.category),
    index("cards_grade_idx").on(table.userId, table.gradeCompany, table.gradeValue),
    index("cards_cert_idx").on(table.certNumber),
    index("cards_thesis_idx").on(table.userId, table.buyThesis),
  ]
);

export const priceSnapshots = sqliteTable(
  "price_snapshots",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    marketValueCents: integer("market_value_cents").notNull(),
    sampleCount: integer("sample_count").notNull().default(1),
    confidence: text("confidence", { enum: ["high", "medium", "low"] })
      .notNull()
      .default("high"),
    granularity: text("granularity", { enum: ["daily", "weekly", "monthly"] })
      .notNull()
      .default("daily"),
    source: text("source", { enum: ["manual", "csv", "api", "inferred", "sale"] })
      .notNull()
      .default("manual"),
    recordedAt: integer("recorded_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("price_snapshots_card_idx").on(table.cardId),
    index("price_snapshots_recorded_at_idx").on(table.recordedAt),
    index("price_snapshots_card_recorded_idx").on(table.cardId, table.recordedAt),
    index("price_snapshots_granularity_recorded_idx").on(table.granularity, table.recordedAt),
  ]
);

export const catalogPriceCache = sqliteTable(
  "catalog_price_cache",
  {
    cacheKey: text("cache_key").primaryKey(),
    source: text("source").notNull(),
    marketValueCents: integer("market_value_cents").notNull(),
    sampleCount: integer("sample_count").notNull().default(1),
    confidence: text("confidence", { enum: ["high", "medium", "low"] })
      .notNull()
      .default("high"),
    payloadJson: text("payload_json").notNull().default("{}"),
    fetchedAt: integer("fetched_at", { mode: "number" }).notNull(),
  },
  (table) => [index("catalog_price_cache_fetched_idx").on(table.fetchedAt)]
);

export const appSettings = sqliteTable(
  "app_settings",
  {
    userId: text("user_id").notNull().default(""),
    key: text("key").notNull(),
    value: text("value").notNull().default(""),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.key] })]
);

export const sales = sqliteTable(
  "sales",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    cardId: text("card_id"),
    cardName: text("card_name").notNull(),
    category: text("category").notNull(),
    setName: text("set_name").notNull().default(""),
    quantity: integer("quantity").notNull().default(1),
    costBasisCents: integer("cost_basis_cents").notNull().default(0),
    salePriceCents: integer("sale_price_cents").notNull(),
    feesCents: integer("fees_cents").notNull().default(0),
    shippingCents: integer("shipping_cents").notNull().default(0),
    platform: text("platform").notNull().default(""),
    buyThesis: text("buy_thesis").notNull().default(""),
    notes: text("notes").notNull().default(""),
    soldAt: integer("sold_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("sales_user_idx").on(table.userId),
    index("sales_sold_at_idx").on(table.soldAt),
  ]
);

export const portfolioDailySnapshots = sqliteTable(
  "portfolio_daily_snapshots",
  {
    userId: text("user_id").notNull().default(""),
    date: text("date").notNull(),
    timestamp: integer("timestamp", { mode: "number" }).notNull(),
    marketValueCents: integer("market_value_cents").notNull(),
    costBasisCents: integer("cost_basis_cents").notNull(),
    cardCount: integer("card_count").notNull(),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.date] })]
);

export const catalogSets = sqliteTable(
  "catalog_sets",
  {
    id: text("id").primaryKey(),
    category: text("category").notNull(),
    setCode: text("set_code").notNull(),
    name: text("name").notNull(),
    brand: text("brand").notNull().default(""),
    eraOrSeries: text("era_or_series").notNull().default(""),
    setType: text("set_type").notNull().default("expansion"),
    parentSetCode: text("parent_set_code").notNull().default(""),
    isDigitalOnly: integer("is_digital_only", { mode: "boolean" }).notNull().default(false),
    releaseYear: integer("release_year"),
    cardCount: integer("card_count").notNull().default(0),
    installed: integer("installed", { mode: "boolean" }).notNull().default(false),
    isCustom: integer("is_custom", { mode: "boolean" }).notNull().default(false),
    sourceUrl: text("source_url"),
    lastSyncedAt: integer("last_synced_at", { mode: "number" }),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("catalog_sets_cat_code_uidx").on(table.category, table.setCode),
    index("catalog_sets_cat_name_idx").on(table.category, table.name),
    index("catalog_sets_cat_year_idx").on(table.category, table.releaseYear),
  ]
);

export const catalogCards = sqliteTable(
  "catalog_cards",
  {
    id: text("id").primaryKey(),
    setId: text("set_id")
      .notNull()
      .references(() => catalogSets.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    name: text("name").notNull(),
    cardNumber: text("card_number").notNull().default(""),
    subset: text("subset").notNull().default(""),
    year: integer("year"),
    rarity: text("rarity").notNull().default(""),
    finishOptions: text("finish_options").notNull().default("[]"),
    parallelOptions: text("parallel_options").notNull().default("[]"),
    imageUrl: text("image_url"),
    marketValueCents: integer("market_value_cents").notNull().default(0),
    externalId: text("external_id").notNull().default(""),
  },
  (table) => [
    index("catalog_cards_set_name_idx").on(table.setId, table.name),
    index("catalog_cards_set_num_idx").on(table.setId, table.cardNumber),
    index("catalog_cards_cat_name_idx").on(table.category, table.name),
  ]
);

export const catalogCardEmbeddings = sqliteTable(
  "catalog_card_embeddings",
  {
    cardId: text("card_id")
      .primaryKey()
      .references(() => catalogCards.id, { onDelete: "cascade" }),
    modelId: text("model_id").notNull(),
    embeddingJson: text("embedding_json").notNull().default(""),
    embeddingBlob: blob("embedding_blob", { mode: "buffer" }),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [index("catalog_card_embeddings_model_idx").on(table.modelId)]
);

export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["price_sync", "clip_preindex", "images_backfill"] }).notNull(),
    status: text("status", { enum: ["pending", "running", "completed", "failed", "cancelled"] })
      .notNull()
      .default("pending"),
    progress: integer("progress").notNull().default(0),
    total: integer("total").notNull().default(0),
    resultJson: text("result_json").notNull().default("{}"),
    error: text("error"),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("jobs_user_idx").on(table.userId),
    index("jobs_status_created_idx").on(table.status, table.createdAt),
  ]
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    cardId: text("card_id").references(() => cards.id, { onDelete: "cascade" }),
    type: text("type", {
      enum: [
        "weekly_digest",
        "price_pop",
        "price_drop",
        "ath_reached",
        "stale_sync",
        "missing_valuation",
        "want_target_hit",
      ],
    }).notNull(),
    severity: text("severity", { enum: ["info", "positive", "warning"] })
      .notNull()
      .default("info"),
    title: text("title").notNull(),
    message: text("message").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    readAt: integer("read_at", { mode: "number" }),
    savedAt: integer("saved_at", { mode: "number" }),
    dismissedAt: integer("dismissed_at", { mode: "number" }),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("notifications_user_dedupe_uidx").on(table.userId, table.dedupeKey),
    index("notifications_user_unread_idx").on(
      table.userId,
      table.dismissedAt,
      table.readAt,
      table.createdAt
    ),
    index("notifications_card_idx").on(table.cardId),
  ]
);

export const mcpTokens = sqliteTable(
  "mcp_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenPrefix: text("token_prefix").notNull(),
    tokenHash: text("token_hash").notNull(),
    scope: text("scope", { enum: ["read", "write"] })
      .notNull()
      .default("read"),
    lastUsedAt: integer("last_used_at", { mode: "number" }),
    revokedAt: integer("revoked_at", { mode: "number" }),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    uniqueIndex("mcp_tokens_hash_uidx").on(table.tokenHash),
    index("mcp_tokens_user_idx").on(table.userId),
  ]
);

export type CollectionRow = typeof collections.$inferSelect;
export type NewCollectionRow = typeof collections.$inferInsert;
export type CardRow = typeof cards.$inferSelect;
export type NewCardRow = typeof cards.$inferInsert;
export type PriceSnapshotRow = typeof priceSnapshots.$inferSelect;
export type AppSettingRow = typeof appSettings.$inferSelect;
export type SaleRow = typeof sales.$inferSelect;
export type NewSaleRow = typeof sales.$inferInsert;
export type PortfolioDailySnapshotRow = typeof portfolioDailySnapshots.$inferSelect;
export type CatalogSetRow = typeof catalogSets.$inferSelect;
export type NewCatalogSetRow = typeof catalogSets.$inferInsert;
export type CatalogCardRow = typeof catalogCards.$inferSelect;
export type NewCatalogCardRow = typeof catalogCards.$inferInsert;
export type McpTokenRow = typeof mcpTokens.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
export type NewNotificationRow = typeof notifications.$inferInsert;
