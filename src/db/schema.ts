import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const collections = sqliteTable("collections", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type", { enum: ["binder", "box", "deck", "vault"] })
    .notNull()
    .default("binder"),
  description: text("description").notNull().default(""),
  createdAt: integer("created_at", { mode: "number" }).notNull(),
});

export const cards = sqliteTable(
  "cards",
  {
    id: text("id").primaryKey(),
    collectionId: text("collection_id").references(() => collections.id, {
      onDelete: "set null",
    }),
    category: text("category", {
      enum: ["mtg", "baseball", "basketball", "football"],
    }).notNull(),
    name: text("name").notNull(),
    setName: text("set_name").notNull().default(""),
    cardNumber: text("card_number").notNull().default(""),
    year: integer("year"),
    condition: text("condition", {
      enum: ["NM", "LP", "MP", "HP", "DMG", "GRADED"],
    })
      .notNull()
      .default("NM"),
    quantity: integer("quantity").notNull().default(1),
    costBasisCents: integer("cost_basis_cents").notNull().default(0),
    marketValueCents: integer("market_value_cents").notNull().default(0),
    lastPriceSyncAt: integer("last_price_sync_at", { mode: "number" }),
    lastPriceSyncStatus: text("last_price_sync_status", {
      enum: ["updated", "no_data", "error"],
    }),
    attributes: text("attributes").notNull().default("{}"),
    notes: text("notes").notNull().default(""),
    createdAt: integer("created_at", { mode: "number" }).notNull(),
    updatedAt: integer("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("cards_category_idx").on(table.category),
    index("cards_collection_idx").on(table.collectionId),
    index("cards_updated_idx").on(table.updatedAt),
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
    source: text("source", { enum: ["manual", "csv", "api"] })
      .notNull()
      .default("manual"),
    recordedAt: integer("recorded_at", { mode: "number" }).notNull(),
  },
  (table) => [index("price_snapshots_card_idx").on(table.cardId)]
);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "number" }).notNull(),
});

export type CollectionRow = typeof collections.$inferSelect;
export type NewCollectionRow = typeof collections.$inferInsert;
export type CardRow = typeof cards.$inferSelect;
export type NewCardRow = typeof cards.$inferInsert;
export type PriceSnapshotRow = typeof priceSnapshots.$inferSelect;
export type AppSettingRow = typeof appSettings.$inferSelect;
