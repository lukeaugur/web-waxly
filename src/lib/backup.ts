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
  extractPromotedCardColumns,
  resolveCostBasisSource,
} from "./validation";

export const BACKUP_ALLOWED_SETTING_KEYS = [
  "csv_mapping_presets",
  "searxng_url",
  "auto_price_snapshot",
  "daily_price_sync_enabled",
] as const;

const backupAllowedSettingSet = new Set<string>(BACKUP_ALLOWED_SETTING_KEYS);
const SQLITE_IN_CLAUSE_CHUNK = 500;

function chunkItems<T>(items: T[], size: number = SQLITE_IN_CLAUSE_CHUNK): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function isSafeHttpUrl(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const vaultBackupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  collections: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      type: z.preprocess((v) => (v === "deck" ? "box" : v), z.enum(COLLECTION_TYPES)),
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
        (v) => (v === "in_deck" || v === "wanted" ? "vaulted" : v),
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
      lastPriceSyncStatus: z
        .enum(["updated", "preserved", "no_data", "error"])
        .nullable()
        .optional(),
      attributes: z.string(),
      imageUrl: z.string().nullable().optional(),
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
        buyThesis: z.string().default(""),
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

export interface RestoreBackupCounts {
  collectionsCount: number;
  cardsCount: number;
  snapshotsCount: number;
  salesCount: number;
}

export function exportVaultBackup(db: WaxlyDb, userId: string): VaultBackup {
  if (!userId.trim()) {
    throw new Error("userId is required to export a vault backup");
  }

  const userCollections = db.select().from(collections).where(eq(collections.userId, userId)).all();
  const userCards = db.select().from(cards).where(eq(cards.userId, userId)).all();
  const userCardIds = userCards.map((c) => c.id);

  const userSnapshots: Array<typeof priceSnapshots.$inferSelect> = [];
  for (const chunk of chunkItems(userCardIds)) {
    userSnapshots.push(
      ...db.select().from(priceSnapshots).where(inArray(priceSnapshots.cardId, chunk)).all()
    );
  }

  const userSales = db.select().from(sales).where(eq(sales.userId, userId)).all();
  const userDaily = db
    .select()
    .from(portfolioDailySnapshots)
    .where(eq(portfolioDailySnapshots.userId, userId))
    .all();
  const userSettings = db
    .select()
    .from(appSettings)
    .where(
      and(
        eq(appSettings.userId, userId),
        inArray(appSettings.key, [...BACKUP_ALLOWED_SETTING_KEYS])
      )
    )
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

type Tx = Parameters<Parameters<WaxlyDb["transaction"]>[0]>[0];

function clearUserVaultData(tx: Tx, userId: string): void {
  const existingCardIds = tx
    .select({ id: cards.id })
    .from(cards)
    .where(eq(cards.userId, userId))
    .all()
    .map((c) => c.id);

  tx.delete(portfolioDailySnapshots).where(eq(portfolioDailySnapshots.userId, userId)).run();
  tx.delete(sales).where(eq(sales.userId, userId)).run();
  for (const chunk of chunkItems(existingCardIds)) {
    tx.delete(priceSnapshots).where(inArray(priceSnapshots.cardId, chunk)).run();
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

export function restoreVaultBackup(
  db: WaxlyDb,
  backup: VaultBackup,
  mode: "merge" | "replace" = "merge",
  userId: string
): RestoreBackupCounts {
  if (!userId.trim()) {
    throw new Error("userId is required to restore a vault backup");
  }

  let collectionsCount = 0;
  let cardsCount = 0;
  let snapshotsCount = 0;
  let salesCount = 0;

  db.transaction((tx) => {
    if (mode === "replace") {
      clearUserVaultData(tx, userId);
    }

    for (const col of backup.collections) {
      const res = tx
        .insert(collections)
        .values({ ...col, userId })
        .onConflictDoNothing()
        .run();
      collectionsCount += res.changes;
    }

    const validCollectionIds = new Set(
      tx
        .select({ id: collections.id })
        .from(collections)
        .where(eq(collections.userId, userId))
        .all()
        .map((c) => c.id)
    );

    for (const card of backup.cards) {
      const safeCollectionId =
        card.collectionId && validCollectionIds.has(card.collectionId) ? card.collectionId : null;
      const promoted = extractPromotedCardColumns(card.attributes);
      const res = tx
        .insert(cards)
        .values({
          ...card,
          userId,
          collectionId: safeCollectionId,
          costBasisSource: resolveCostBasisSource(card.costBasisCents, card.costBasisSource),
          listedPriceCents: card.listedPriceCents ?? 0,
          priceConfidence: card.priceConfidence ?? null,
          priceSampleCount: card.priceSampleCount ?? 0,
          athCents: card.athCents ?? card.marketValueCents,
          prev30dCents: card.prev30dCents ?? 0,
          lastPriceSyncAt: card.lastPriceSyncAt ?? null,
          lastPriceSyncStatus: card.lastPriceSyncStatus ?? null,
          ...promoted,
          ...(card.imageUrl !== undefined ? { imageUrl: card.imageUrl } : {}),
        })
        .onConflictDoNothing()
        .run();
      cardsCount += res.changes;
    }

    const ownedCardIds = new Set(
      tx
        .select({ id: cards.id })
        .from(cards)
        .where(eq(cards.userId, userId))
        .all()
        .map((c) => c.id)
    );

    for (const snap of backup.priceSnapshots) {
      if (!ownedCardIds.has(snap.cardId)) continue;
      const res = tx.insert(priceSnapshots).values(snap).onConflictDoNothing().run();
      snapshotsCount += res.changes;
    }

    for (const sale of backup.sales) {
      const safeCardId = sale.cardId && ownedCardIds.has(sale.cardId) ? sale.cardId : null;
      const res = tx
        .insert(sales)
        .values({ ...sale, userId, cardId: safeCardId })
        .onConflictDoNothing()
        .run();
      salesCount += res.changes;
    }

    for (const daily of backup.portfolioDailySnapshots) {
      tx.insert(portfolioDailySnapshots)
        .values({ ...daily, userId })
        .onConflictDoNothing()
        .run();
    }

    for (const setting of backup.settings ?? []) {
      if (!backupAllowedSettingSet.has(setting.key)) continue;
      if (setting.key === "searxng_url" && !isSafeHttpUrl(setting.value)) continue;
      tx.insert(appSettings)
        .values({ ...setting, userId })
        .onConflictDoNothing()
        .run();
    }
  });

  return { collectionsCount, cardsCount, snapshotsCount, salesCount };
}
