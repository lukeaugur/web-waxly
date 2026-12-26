import { randomUUID } from "node:crypto";
import { and, eq, notInArray } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, collections, priceSnapshots, type CardRow } from "@/db/schema";
import { computeWeightedUnitCostCents, findMatchingCard } from "@/lib/duplicates";
import {
  extractPromotedCardColumns,
  NON_OWNED_STATUSES,
  resolveCostBasisSource,
  type CreateCardInput,
} from "@/lib/validation";

export class InvalidCollectionError extends Error {
  constructor(message = "Collection not found.") {
    super(message);
    this.name = "InvalidCollectionError";
  }
}

/** Verifies a non-null `collectionId` belongs to `userId` before linking cards to it. */
export function assertOwnedCollectionId(
  db: WaxlyDb,
  userId: string,
  collectionId: string | null | undefined
): void {
  if (!collectionId) return;
  const row = db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.id, collectionId), eq(collections.userId, userId)))
    .get();
  if (!row) {
    throw new InvalidCollectionError("Selected binder/box was not found.");
  }
}

export interface UpsertOwnedCardResult {
  card: CardRow;
  merged: boolean;
}

/**
 * Inserts a new card (with initial manual price snapshot) or increments quantity on an
 * existing matching owned card in the same binder and condition.
 */
export function upsertOwnedCard(
  db: WaxlyDb,
  userId: string,
  data: CreateCardInput
): UpsertOwnedCardResult {
  const now = Date.now();

  return db.transaction((tx) => {
    assertOwnedCollectionId(tx as unknown as WaxlyDb, userId, data.collectionId);

    if (data.status !== "sold") {
      const existingCandidates = tx
        .select()
        .from(cards)
        .where(
          and(
            eq(cards.userId, userId),
            eq(cards.category, data.category),
            notInArray(cards.status, [...NON_OWNED_STATUSES])
          )
        )
        .all();
      const duplicate = findMatchingCard(
        {
          collectionId: data.collectionId ?? null,
          category: data.category,
          name: data.name,
          setName: data.setName,
          cardNumber: data.cardNumber,
          condition: data.condition,
          attributes: data.attributes,
        },
        existingCandidates
      );
      if (duplicate) {
        const nextQuantity = duplicate.quantity + data.quantity;
        const incomingCostSource = resolveCostBasisSource(data.costBasisCents, data.costBasisSource);
        const nextCostBasisCents = computeWeightedUnitCostCents(
          duplicate.costBasisCents,
          duplicate.quantity,
          data.costBasisCents,
          data.quantity
        );
        const nextCostBasisSource =
          duplicate.costBasisSource === "unknown" && data.costBasisCents > 0
            ? incomingCostSource
            : duplicate.costBasisSource;
        const shouldFillMarket = duplicate.marketValueCents <= 0 && data.marketValueCents > 0;
        const updatedCard = tx
          .update(cards)
          .set({
            quantity: nextQuantity,
            costBasisCents: nextCostBasisCents,
            costBasisSource: nextCostBasisSource,
            ...(shouldFillMarket
              ? {
                  marketValueCents: data.marketValueCents,
                  athCents: Math.max(duplicate.athCents ?? 0, data.marketValueCents),
                }
              : {}),
            updatedAt: now,
          })
          .where(and(eq(cards.id, duplicate.id), eq(cards.userId, userId)))
          .returning()
          .get();
        return { card: updatedCard, merged: true };
      }
    }

    const id = randomUUID();
    const newCard = {
      id,
      userId,
      collectionId: data.collectionId ?? null,
      category: data.category,
      name: data.name,
      setName: data.setName,
      cardNumber: data.cardNumber,
      year: data.year ?? null,
      condition: data.condition,
      status: data.status,
      quantity: data.quantity,
      costBasisCents: data.costBasisCents,
      costBasisSource: resolveCostBasisSource(data.costBasisCents, data.costBasisSource),
      marketValueCents: data.marketValueCents,
      listedPriceCents: data.listedPriceCents,
      athCents: data.marketValueCents,
      priceLocked: data.priceLocked,
      attributes: JSON.stringify(data.attributes ?? {}),
      ...extractPromotedCardColumns(data.attributes),
      notes: data.notes,
      createdAt: now,
      updatedAt: now,
    };

    const row = tx.insert(cards).values(newCard).returning().get();
    tx.insert(priceSnapshots)
      .values({
        id: randomUUID(),
        cardId: id,
        marketValueCents: data.marketValueCents,
        source: "manual",
        recordedAt: now,
      })
      .run();
    return { card: row, merged: false };
  });
}
