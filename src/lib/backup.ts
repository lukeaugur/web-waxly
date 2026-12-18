import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { WaxlyDb } from "@/db";
import {
  appSettings,
  cards,
  collections,
  portfolioDailySnapshots,
  priceSnapshots,
  sales,
} from "@/db/schema";
import {
  CARD_STATUSES,
  categorySlugSchema,
  COLLECTION_TYPES,
  CONDITIONS,
  COST_BASIS_SOURCES,
  resolveCostBasisSource,
} from "./validation";

export const BACKUP_ALLOWED_SETTING_KEYS = [
  "csv_mapping_presets",
  "searxng_url",
  "auto_price_snapshot",
  "daily_price_sync_enabled",
] as const;

const backupAllowedSettingSet = new Set<string>(BACKUP_ALLOWED_SETTING_KEYS);

export const vaultBackupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  collections: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      type: z.preprocess(
        (v) => (v === "deck" ? "box" : v),
        z.enum(COLLECTION_TYPES)
      ),
      description: z.string(),
      createdAt: z.number().int(),
    })
  ),
  cards: z.array(
    z.object({
      id: z.string().min(1),
      collectionId: z.string().nullable(),
      category: categorySlugSchema,
      name: z.string().min(1),
      setName: z.string(),
      cardNumber: z.string(),
      year: z.number().int().nullable(),
      condition: z.enum(CONDITIONS),
      status: z.preprocess(
        (v) => (v === "in_deck" ? "vaulted" : v),
        z.enum(CARD_STATUSES).default("vaulted")
      ),
      quantity: z.number().int().min(0),
      costBasisCents: z.number().int().min(0),
      costBasisSource: z.enum(COST_BASIS_SOURCES).optional(),
      marketValueCents: z.number().int().min(0),
      listedPriceCents: z.number().int().min(0).optional(),
      priceLocked: z.boolean().default(false),
      priceConfidence: z.enum(["high", "medium", "low"]).nullable().optional(),
      priceSampleCount: z.number().int().min(0).optional(),
      athCents: z.number().int().min(0).optional(),
      prev30dCents: z.number().int().min(0).optional(),
      lastPriceSyncAt: z.number().int().nullable().optional(),
      lastPriceSyncStatus: z.enum(["updated", "preserved", "no_data", "error"]).nullable().optional(),
      attributes: z.string(),
      notes: z.string(),
      createdAt: z.number().int(),
      updatedAt: z.number().int(),
    })
  ),
  priceSnapshots: z.array(
    z.object({
      id: z.string().min(1),
      cardId: z.string().min(1),
      marketValueCents: z.number().int().min(0),
      sampleCount: z.number().int().min(1).optional(),
      confidence: z.enum(["high", "medium", "low"]).optional(),
      granularity: z.enum(["daily", "weekly", "monthly"]).optional(),
      source: z.enum(["manual", "csv", "api", "inferred", "sale"]),
      recordedAt: z.number().int(),
    })
  ),
  sales: z
    .array(
      z.object({
        id: z.string().min(1),
        cardId: z.string().nullable(),
        cardName: z.string().min(1),
        category: categorySlugSchema,
        setName: z.string(),
        quantity: z.number().int().min(1),
        costBasisCents: z.number().int().min(0),
        salePriceCents: z.number().int().min(0),
        feesCents: z.number().int().min(0).default(0),
        shippingCents: z.number().int().min(0).default(0),
        platform: z.string(),
        notes: z.string(),
        soldAt: z.number().int(),
      })
    )
    .default([]),
  portfolioDailySnapshots: z
    .array(
      z.object({
        date: z.string().min(1),
        timestamp: z.number().int(),
        marketValueCents: z.number().int().min(0),
        costBasisCents: z.number().int().min(0),
        cardCount: z.number().int().min(0),
        updatedAt: z.number().int(),
      })
    )
    .default([]),
  settings: z
    .array(
      z.object({
        key: z.string().min(1),
        value: z.string(),
        updatedAt: z.number().int(),
      })
    )
    .default([]),
});

export type VaultBackup = z.infer<typeof vaultBackupSchema>;

export function exportVaultBackup(db: WaxlyDb, userId?: string): VaultBackup {
  const userCollections = userId
    ? db.select().from(collections).where(eq(collections.userId, userId)).all()
    : db.select().from(collections).all();
  const userCards = userId
    ? db.select().from(cards).where(eq(cards.userId, userId)).all()
    : db.select().from(cards).all();
  const userCardIds = userCards.map((c) => c.id);
  const CHUNK_SIZE = 500;
  let userSnapshots: Array<typeof priceSnapshots.$inferSelect> = [];
  if (userId) {
    for (let i = 0; i < userCardIds.length; i += CHUNK_SIZE) {
      const chunk = userCardIds.slice(i, i + CHUNK_SIZE);
      userSnapshots.push(
        ...db.select().from(priceSnapshots).where(inArray(priceSnapshots.cardId, chunk)).all()
      );
    }
  } else {
    userSnapshots = db.select().from(priceSnapshots).all();
  }
  const userSales = userId
    ? db.select().from(sales).where(eq(sales.userId, userId)).all()
    : db.select().from(sales).all();
  const userDaily = userId
    ? db
        .select()
        .from(portfolioDailySnapshots)
        .where(eq(portfolioDailySnapshots.userId, userId))
        .all()
    : db.select().from(portfolioDailySnapshots).all();
  const userSettings = userId
    ? db
        .select()
        .from(appSettings)
        .where(
          and(
            eq(appSettings.userId, userId),
            inArray(appSettings.key, [...BACKUP_ALLOWED_SETTING_KEYS])
          )
        )
        .all()
    : db
        .select()
        .from(appSettings)
        .where(inArray(appSettings.key, [...BACKUP_ALLOWED_SETTING_KEYS]))
        .all();

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: userCollections,
    cards: userCards,
    priceSnapshots: userSnapshots,
    sales: userSales,
    portfolioDailySnapshots: userDaily,
    settings: userSettings,
  };
}

export function restoreVaultBackup(
  db: WaxlyDb,
  backup: VaultBackup,
  mode: "merge" | "replace" = "merge",
  userId: string
): {
  collectionsCount: number;
  cardsCount: number;
  snapshotsCount: number;
  salesCount: number;
} {
  db.transaction((tx) => {
    if (mode === "replace") {
      const existingCardIds = tx
        .select({ id: cards.id })
        .from(cards)
        .where(eq(cards.userId, userId))
        .all()
        .map((c) => c.id);
      tx.delete(portfolioDailySnapshots)
        .where(eq(portfolioDailySnapshots.userId, userId))
        .run();
      tx.delete(sales).where(eq(sales.userId, userId)).run();
      const CHUNK_SIZE = 500;
      for (let i = 0; i < existingCardIds.length; i += CHUNK_SIZE) {
        tx.delete(priceSnapshots)
          .where(inArray(priceSnapshots.cardId, existingCardIds.slice(i, i + CHUNK_SIZE)))
          .run();
      }
      tx.delete(cards).where(eq(cards.userId, userId)).run();
      tx.delete(collections).where(eq(collections.userId, userId)).run();
      tx.delete(appSettings)
        .where(
          and(
            eq(appSettings.userId, userId),
            inArray(appSettings.key, [...BACKUP_ALLOWED_SETTING_KEYS])
          )
        )
        .run();
    }

    if (backup.collections.length > 0) {
      for (const col of backup.collections) {
        tx.insert(collections)
          .values({ ...col, userId })
          .onConflictDoNothing()
          .run();
      }
    }

    if (backup.cards.length > 0) {
      for (const card of backup.cards) {
        tx.insert(cards)
          .values({
            ...card,
            userId,
            costBasisSource: resolveCostBasisSource(card.costBasisCents, card.costBasisSource),
            listedPriceCents: card.listedPriceCents ?? 0,
            priceConfidence: card.priceConfidence ?? null,
            priceSampleCount: card.priceSampleCount ?? 0,
            athCents: card.athCents ?? card.marketValueCents,
            prev30dCents: card.prev30dCents ?? 0,
            lastPriceSyncAt: card.lastPriceSyncAt ?? null,
            lastPriceSyncStatus: card.lastPriceSyncStatus ?? null,
          })
          .onConflictDoNothing()
          .run();
      }
    }

    if (backup.priceSnapshots.length > 0) {
      for (const snap of backup.priceSnapshots) {
        tx.insert(priceSnapshots).values(snap).onConflictDoNothing().run();
      }
    }

    if (backup.sales.length > 0) {
      for (const sale of backup.sales) {
        tx.insert(sales)
          .values({ ...sale, userId })
          .onConflictDoNothing()
          .run();
      }
    }

    if (backup.portfolioDailySnapshots.length > 0) {
      for (const daily of backup.portfolioDailySnapshots) {
        tx.insert(portfolioDailySnapshots).values(daily).onConflictDoNothing().run();
      }
    }

    for (const setting of backup.settings ?? []) {
      if (!backupAllowedSettingSet.has(setting.key)) continue;
      tx.insert(appSettings).values(setting).onConflictDoNothing().run();
    }
  });

  return {
    collectionsCount: backup.collections.length,
    cardsCount: backup.cards.length,
    snapshotsCount: backup.priceSnapshots.length,
    salesCount: backup.sales.length,
  };
}
