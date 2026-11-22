import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards, sales } from "@/db/schema";
import { logger } from "@/lib/logger";
import { removeCardPhotoFiles } from "@/lib/photos";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { parseCardAttributes, sellCardSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = sellCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db.select().from(cards).where(eq(cards.id, id)).get();
    if (!existing) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const { quantity, salePriceCents, feesCents, shippingCents, platform, notes, soldAt } = parsed.data;
    if (quantity > existing.quantity) {
      return NextResponse.json(
        { error: `Cannot sell ${quantity}; only ${existing.quantity} in inventory` },
        { status: 400 }
      );
    }

    const now = Date.now();
    const attrs = parseCardAttributes(existing.attributes);
    const buyThesis = typeof attrs.buyThesis === "string" ? attrs.buyThesis : "";
    const saleRow = {
      id: randomUUID(),
      cardId: existing.id,
      cardName: existing.name,
      category: existing.category,
      setName: existing.setName,
      quantity,
      costBasisCents: existing.costBasisCents,
      salePriceCents,
      feesCents,
      shippingCents,
      platform,
      buyThesis,
      notes,
      soldAt: soldAt ?? now,
    };

    const remainingQuantity = existing.quantity - quantity;
    const deleted = remainingQuantity <= 0;

    db.transaction((tx) => {
      tx.insert(sales).values(saleRow).run();
      if (deleted) {
        tx.delete(cards).where(eq(cards.id, existing.id)).run();
      } else {
        tx.update(cards)
          .set({ quantity: remainingQuantity, updatedAt: now })
          .where(eq(cards.id, existing.id))
          .run();
      }
    });

    if (deleted) {
      removeCardPhotoFiles(existing.id);
    }
    incrementFeatureUsage(db, "sale_logged");

    return NextResponse.json({ sale: saleRow, remainingQuantity, deleted }, { status: 201 });
  } catch (error) {
    logger.error("api/cards/[id]/sell", "POST failed", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
