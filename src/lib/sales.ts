import { randomUUID } from "node:crypto";
import { and, eq, gte, ne } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, sales, type NewSaleRow } from "@/db/schema";
import { parseCardAttributes } from "./validation";

export type SaleErrorCode =
  | "CARD_NOT_FOUND"
  | "SALE_NOT_FOUND"
  | "INVALID_SALE_INPUT"
  | "CARD_ALREADY_SOLD"
  | "INSUFFICIENT_INVENTORY";

export class SaleDomainError extends Error {
  constructor(
    public readonly code: SaleErrorCode,
    message: string
  ) {
    super(message);
    this.name = "SaleDomainError";
  }
}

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

export interface UndoSaleResult {
  restoredCardId: string | null;
  restoredQuantity: number;
}

function assertValidSaleInput(input: RecordSaleInput): void {
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new SaleDomainError("INVALID_SALE_INPUT", "Sale quantity must be a positive integer");
  }
  const moneyFields: Array<[string, number]> = [
    ["salePriceCents", input.salePriceCents],
    ["feesCents", input.feesCents],
    ["shippingCents", input.shippingCents],
  ];
  for (const [name, value] of moneyFields) {
    if (!Number.isInteger(value) || value < 0) {
      throw new SaleDomainError("INVALID_SALE_INPUT", `${name} must be a non-negative integer`);
    }
  }
}

function resolveBuyThesis(promoted: string | null | undefined, attributesJson: string): string {
  if (promoted && promoted.trim()) return promoted.trim();
  const attrs = parseCardAttributes(attributesJson);
  return typeof attrs.buyThesis === "string" ? attrs.buyThesis.trim() : "";
}

/**
 * Atomically records a sale in `sales` and decrements the card's `quantity`.
 * When the final copy is sold, soft-archives the card (`quantity = 0`, `status = "sold"`)
 * so price history and photos remain intact and sales can be undone.
 */
export function recordCardSale(
  db: WaxlyDb,
  cardId: string,
  input: RecordSaleInput,
  nowMs: number = Date.now(),
  userId?: string
): RecordSaleResult {
  assertValidSaleInput(input);

  return db.transaction((tx) => {
    const scope = userId
      ? and(eq(cards.id, cardId), eq(cards.userId, userId))
      : eq(cards.id, cardId);
    const existing = tx.select().from(cards).where(scope).get();
    if (!existing) {
      throw new SaleDomainError("CARD_NOT_FOUND", "Card not found");
    }
    if (existing.status === "sold") {
      throw new SaleDomainError("CARD_ALREADY_SOLD", "Cannot sell an already-archived card");
    }
    if (input.quantity > existing.quantity) {
      throw new SaleDomainError(
        "INSUFFICIENT_INVENTORY",
        `Cannot sell ${input.quantity}; only ${existing.quantity} in inventory`
      );
    }

    const remainingQuantity = existing.quantity - input.quantity;
    const archived = remainingQuantity === 0;

    const updated = tx
      .update(cards)
      .set({
        quantity: remainingQuantity,
        ...(archived ? { status: "sold" as const } : {}),
        updatedAt: nowMs,
      })
      .where(
        and(
          eq(cards.id, existing.id),
          eq(cards.userId, existing.userId),
          ne(cards.status, "sold"),
          gte(cards.quantity, input.quantity)
        )
      )
      .run();

    if (updated.changes === 0) {
      throw new SaleDomainError(
        "INSUFFICIENT_INVENTORY",
        `Cannot sell ${input.quantity}; insufficient inventory`
      );
    }

    const saleRow: NewSaleRow = {
      id: randomUUID(),
      userId: existing.userId,
      cardId: existing.id,
      cardName: existing.name,
      category: existing.category,
      setName: existing.setName,
      quantity: input.quantity,
      costBasisCents: existing.costBasisCents,
      salePriceCents: input.salePriceCents,
      feesCents: input.feesCents,
      shippingCents: input.shippingCents,
      platform: input.platform.trim(),
      buyThesis: resolveBuyThesis(existing.buyThesis, existing.attributes),
      notes: input.notes.trim(),
      soldAt: input.soldAt ?? nowMs,
    };

    tx.insert(sales).values(saleRow).run();
    return { sale: saleRow, remainingQuantity, archived };
  });
}

/**
 * Atomically deletes a sale record and restores the sold quantity back to its card row
 * (re-activating `"sold"` cards back to `"vaulted"`).
 */
export function undoCardSale(
  db: WaxlyDb,
  saleId: string,
  nowMs: number = Date.now(),
  userId?: string
): UndoSaleResult {
  return db.transaction((tx) => {
    const scope = userId
      ? and(eq(sales.id, saleId), eq(sales.userId, userId))
      : eq(sales.id, saleId);
    const existing = tx.select().from(sales).where(scope).get();
    if (!existing) {
      throw new SaleDomainError("SALE_NOT_FOUND", "Sale record not found");
    }

    const deleted = tx
      .delete(sales)
      .where(and(eq(sales.id, saleId), eq(sales.userId, existing.userId)))
      .run();
    if (deleted.changes === 0) {
      throw new SaleDomainError("SALE_NOT_FOUND", "Sale record not found");
    }

    let restoredCardId: string | null = null;
    let restoredQuantity = 0;

    if (existing.cardId) {
      const card = tx
        .select()
        .from(cards)
        .where(and(eq(cards.id, existing.cardId), eq(cards.userId, existing.userId)))
        .get();
      if (card) {
        restoredCardId = card.id;
        restoredQuantity = card.quantity + existing.quantity;
        tx.update(cards)
          .set({
            quantity: restoredQuantity,
            status: card.status === "sold" ? "vaulted" : card.status,
            updatedAt: nowMs,
          })
          .where(and(eq(cards.id, card.id), eq(cards.userId, existing.userId)))
          .run();
      }
    }

    return { restoredCardId, restoredQuantity };
  });
}
