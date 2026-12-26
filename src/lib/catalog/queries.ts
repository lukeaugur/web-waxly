import { randomUUID } from "node:crypto";
import { and, desc, eq, like, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { WaxlyDb } from "@/db";
import { catalogCards, catalogSets, type CatalogSetRow } from "@/db/schema";
import { type CardCategory } from "../validation";
import { customSetInputSchema, slugifySetCode, type CatalogCardWithSet } from "./types";

/** Creates or updates a custom/sports catalog set and its optional card checklist. */
export function upsertCustomCatalogSet(
  db: WaxlyDb,
  input: z.input<typeof customSetInputSchema>,
  userId?: string
): { set: CatalogSetRow; cardCount: number } {
  const parsed = customSetInputSchema.parse(input);
  const now = Date.now();
  const code = (
    parsed.setCode?.trim() || slugifySetCode(parsed.name, parsed.releaseYear)
  ).toLowerCase();
  const id = `${parsed.category}:${code}`;
  const ownerTag = userId ? `waxly-user:${userId}` : null;

  const existing = db.select().from(catalogSets).where(eq(catalogSets.id, id)).get();
  if (existing && !existing.isCustom) {
    throw new Error("Permission denied: cannot overwrite an official catalog set.");
  }
  if (existing?.isCustom && ownerTag && existing.sourceUrl !== ownerTag) {
    throw new Error("Permission denied: a custom set with this code already exists for another user.");
  }

  db.transaction((tx) => {
    tx.insert(catalogSets)
      .values({
        id,
        category: parsed.category,
        setCode: code,
        name: parsed.name.trim(),
        releaseYear: parsed.releaseYear ?? null,
        cardCount: parsed.cards.length,
        installed: true,
        isCustom: true,
        sourceUrl: ownerTag,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [catalogSets.category, catalogSets.setCode],
        set: {
          name: parsed.name.trim(),
          releaseYear: parsed.releaseYear ?? null,
          cardCount: parsed.cards.length,
          installed: true,
          sourceUrl: existing?.sourceUrl ?? ownerTag,
          lastSyncedAt: now,
          updatedAt: now,
        },
      })
      .run();

    tx.delete(catalogCards).where(eq(catalogCards.setId, id)).run();
    for (const card of parsed.cards) {
      tx.insert(catalogCards)
        .values({
          id: randomUUID(),
          setId: id,
          category: parsed.category,
          name: card.name.trim(),
          cardNumber: card.cardNumber?.trim() ?? "",
          year: card.year ?? parsed.releaseYear ?? null,
          rarity: card.rarity?.trim() ?? "",
          finishOptions: "[]",
          imageUrl: null,
          marketValueCents: card.marketValueCents ?? 0,
          externalId: "",
        })
        .run();
    }
  });

  const saved = db.select().from(catalogSets).where(eq(catalogSets.id, id)).get()!;
  return { set: saved, cardCount: parsed.cards.length };
}

/** Clears a cached set's cards (or deletes a custom set entirely). */
export function clearCachedCatalogSet(db: WaxlyDb, setId: string, userId?: string): void {
  const existing = db.select().from(catalogSets).where(eq(catalogSets.id, setId)).get();
  if (!existing) return;
  const ownerTag = userId ? `waxly-user:${userId}` : null;
  if (existing.isCustom && ownerTag && existing.sourceUrl !== ownerTag) {
    throw new Error("Permission denied: you do not have permission to delete this custom set.");
  }

  db.transaction((tx) => {
    tx.delete(catalogCards).where(eq(catalogCards.setId, setId)).run();
    if (existing.isCustom) {
      tx.delete(catalogSets).where(eq(catalogSets.id, setId)).run();
    } else {
      tx.update(catalogSets)
        .set({ installed: false, lastSyncedAt: null, updatedAt: Date.now() })
        .where(eq(catalogSets.id, setId))
        .run();
    }
  });
}

export const uninstallCatalogSet = clearCachedCatalogSet;


export function searchCatalogSets(
  db: WaxlyDb,
  options?: {
    category?: CardCategory;
    query?: string;
    installedOnly?: boolean;
    limit?: number;
  }
): CatalogSetRow[] {
  const conditions = [eq(catalogSets.isDigitalOnly, false)];
  if (options?.category) {
    conditions.push(eq(catalogSets.category, options.category));
  }
  if (options?.installedOnly) {
    conditions.push(eq(catalogSets.installed, true));
  }
  if (options?.query?.trim()) {
    const pattern = `%${options.query.trim()}%`;
    const queryCondition = or(like(catalogSets.name, pattern), like(catalogSets.setCode, pattern));
    if (queryCondition) conditions.push(queryCondition);
  }

  return db
    .select()
    .from(catalogSets)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(catalogSets.installed), desc(catalogSets.releaseYear), catalogSets.name)
    .limit(options?.limit ?? 50)
    .all();
}

/** Searches installed catalog_cards by setId/setName, category, and card name/number query. */
export function searchCatalogCards(
  db: WaxlyDb,
  options: {
    category?: CardCategory;
    setId?: string;
    setName?: string;
    query?: string;
    limit?: number;
  }
): CatalogCardWithSet[] {
  const conditions = [];
  if (options.category) {
    conditions.push(eq(catalogCards.category, options.category));
  }
  if (options.setId) {
    conditions.push(eq(catalogCards.setId, options.setId));
  }
  if (options.setName?.trim()) {
    conditions.push(like(catalogSets.name, `%${options.setName.trim()}%`));
  }
  if (options.query?.trim()) {
    const pattern = `%${options.query.trim()}%`;
    conditions.push(or(like(catalogCards.name, pattern), like(catalogCards.cardNumber, pattern)));
  }

  return db
    .select({
      id: catalogCards.id,
      setId: catalogCards.setId,
      category: catalogCards.category,
      name: catalogCards.name,
      cardNumber: catalogCards.cardNumber,
      subset: catalogCards.subset,
      year: catalogCards.year,
      rarity: catalogCards.rarity,
      finishOptions: catalogCards.finishOptions,
      parallelOptions: catalogCards.parallelOptions,
      imageUrl: catalogCards.imageUrl,
      marketValueCents: catalogCards.marketValueCents,
      externalId: catalogCards.externalId,
      setName: catalogSets.name,
      setCode: catalogSets.setCode,
      setReleaseYear: catalogSets.releaseYear,
    })
    .from(catalogCards)
    .innerJoin(catalogSets, eq(catalogCards.setId, catalogSets.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(catalogCards.cardNumber, catalogCards.name)
    .limit(options.limit ?? 25)
    .all();
}

/**
 * Learn-as-you-go: records a newly added card's set and card printing into
 * catalog_sets / catalog_cards so future entries autofill from your vault's sets.
 */
export function learnCardIntoCatalog(
  db: WaxlyDb,
  input: {
    category: CardCategory;
    setName: string;
    year?: number | null;
    name: string;
    cardNumber?: string;
    marketValueCents?: number;
  }
): { learned: boolean; setId?: string } {
  const trimmedSet = input.setName.trim();
  const trimmedName = input.name.trim();
  if (!trimmedSet || !trimmedName) return { learned: false };

  const normSet = trimmedSet.toLowerCase();
  const normName = trimmedName.toLowerCase();
  const normNum = (input.cardNumber ?? "").trim().toLowerCase();
  const now = Date.now();

  let targetSet = db
    .select()
    .from(catalogSets)
    .where(
      and(
        eq(catalogSets.category, input.category),
        sql`lower(${catalogSets.name}) = ${normSet}`
      )
    )
    .get();

  if (!targetSet) {
    const code = slugifySetCode(trimmedSet, input.year);
    const id = `${input.category}:${code}`;
    db.insert(catalogSets)
      .values({
        id,
        category: input.category,
        setCode: code,
        name: trimmedSet,
        releaseYear: input.year ?? null,
        cardCount: 0,
        installed: true,
        isCustom: true,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .run();
    targetSet = db.select().from(catalogSets).where(eq(catalogSets.id, id)).get();
  }

  if (!targetSet) return { learned: false };

  const existingCard = db
    .select({ id: catalogCards.id })
    .from(catalogCards)
    .where(
      and(
        eq(catalogCards.setId, targetSet.id),
        sql`lower(${catalogCards.name}) = ${normName}`,
        sql`lower(${catalogCards.cardNumber}) = ${normNum}`
      )
    )
    .get();

  if (existingCard) {
    return { learned: false, setId: targetSet.id };
  }

  db.transaction((tx) => {
    tx.insert(catalogCards)
      .values({
        id: randomUUID(),
        setId: targetSet.id,
        category: input.category,
        name: trimmedName,
        cardNumber: (input.cardNumber ?? "").trim(),
        year: input.year ?? targetSet.releaseYear ?? null,
        rarity: "",
        finishOptions: "[]",
        imageUrl: null,
        marketValueCents: Math.max(0, input.marketValueCents ?? 0),
        externalId: "",
      })
      .run();

    if (targetSet.isCustom) {
      tx.update(catalogSets)
        .set({
          cardCount: targetSet.cardCount + 1,
          installed: true,
          updatedAt: now,
        })
        .where(eq(catalogSets.id, targetSet.id))
        .run();
    }
  });

  return { learned: true, setId: targetSet.id };
}
