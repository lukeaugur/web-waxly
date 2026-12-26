import { randomUUID } from "node:crypto";
import { and, eq, notInArray } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, priceSnapshots, type CardRow } from "@/db/schema";
import { computeWeightedUnitCostCents, findMatchingCard } from "@/lib/duplicates";
import {
  extractPromotedCardColumns,
  NON_OWNED_STATUSES,
  resolveCostBasisSource,
  type CreateCardInput,
} from "@/lib/validation";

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

  if (data.status !== "sold") {
    const existingCandidates = db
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
      const updatedCard = db.transaction((tx) => {
        return tx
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
      });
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

  const inserted = db.transaction((tx) => {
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
    return row;
  });

  return { card: inserted, merged: false };
}
