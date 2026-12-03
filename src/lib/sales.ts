import { randomUUID } from "node:crypto";
import { and, eq, gte } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, sales, type NewSaleRow } from "@/db/schema";
import { parseCardAttributes } from "./validation";

export interface RecordSaleInput {
  quantity: number;
  salePriceCents: number;
  feesCents: number;
  shippingCents: number;
  platform: string;
  notes: string;
  soldAt?: number;
}

export interface RecordSaleResult {
  sale: NewSaleRow;
  remainingQuantity: number;
  archived: boolean;
}

/**
 * Records a sale in `sales` and decrements the card's `quantity`. When the final
 * copy is sold, soft-archives the card (`quantity = 0`, `status = "sold"`) instead
 * of hard-deleting it so history and photos remain intact and sales can be undone.
 */
export function recordCardSale(
  db: WaxlyDb,
  cardId: string,
  input: RecordSaleInput,
  nowMs: number = Date.now()
): RecordSaleResult {
  return db.transaction((tx) => {
    const existing = tx.select().from(cards).where(eq(cards.id, cardId)).get();
    if (!existing) {
      throw new Error("CARD_NOT_FOUND");
    }
    if (input.quantity > existing.quantity) {
      throw new Error(`Cannot sell ${input.quantity}; only ${existing.quantity} in inventory`);
    }

    const remainingQuantity = existing.quantity - input.quantity;
    const archived = remainingQuantity <= 0;

    const updated = tx
      .update(cards)
      .set({
        quantity: Math.max(0, remainingQuantity),
        ...(archived ? { status: "sold" as const } : {}),
        updatedAt: nowMs,
      })
      .where(and(eq(cards.id, existing.id), gte(cards.quantity, input.quantity)))
      .run();

    if (updated.changes === 0) {
      throw new Error(`Cannot sell ${input.quantity}; insufficient inventory`);
    }

    const attrs = parseCardAttributes(existing.attributes);
    const buyThesis = typeof attrs.buyThesis === "string" ? attrs.buyThesis : "";
    const saleRow: NewSaleRow = {
      id: randomUUID(),
      userId: existing.userId ?? null,
      cardId: existing.id,
      cardName: existing.name,
      category: existing.category,
      setName: existing.setName,
      quantity: input.quantity,
      costBasisCents: existing.costBasisCents,
      salePriceCents: input.salePriceCents,
      feesCents: input.feesCents,
      shippingCents: input.shippingCents,
      platform: input.platform,
      buyThesis,
      notes: input.notes,
      soldAt: input.soldAt ?? nowMs,
    };

    tx.insert(sales).values(saleRow).run();

    return { sale: saleRow, remainingQuantity: Math.max(0, remainingQuantity), archived };
  });
}

/**
 * Deletes a sale record and restores the sold quantity back to its card row
 * (re-activating `"sold"` cards back to `"vaulted"`).
 */
export function undoCardSale(
  db: WaxlyDb,
  saleId: string,
  nowMs: number = Date.now()
): { restoredCardId: string | null; restoredQuantity: number } {
  return db.transaction((tx) => {
    const existing = tx.select().from(sales).where(eq(sales.id, saleId)).get();
    if (!existing) {
      throw new Error("SALE_NOT_FOUND");
    }

    const deleted = tx.delete(sales).where(eq(sales.id, saleId)).run();
    if (deleted.changes === 0) {
      throw new Error("SALE_NOT_FOUND");
    }

    let restoredCardId: string | null = null;
    let restoredQuantity = 0;

    if (existing.cardId) {
      const card = tx.select().from(cards).where(eq(cards.id, existing.cardId)).get();
      if (card) {
        restoredCardId = card.id;
        restoredQuantity = card.quantity + existing.quantity;
        tx.update(cards)
          .set({
            quantity: restoredQuantity,
            status: card.status === "sold" ? "vaulted" : card.status,
            updatedAt: nowMs,
          })
          .where(eq(cards.id, card.id))
          .run();
      }
    }

    return { restoredCardId, restoredQuantity };
  });
}
