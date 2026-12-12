import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { recordCardSale } from "@/lib/sales";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { sellCardSchema } from "@/lib/validation";

export const POST = withAuth(
  async (request, userId, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const bodyResult = await parseValidatedBody(request, sellCardSchema);
    if (!bodyResult.ok) return bodyResult.response;

    try {
      const db = getDb();
      const owned = db
        .select({ id: cards.id })
        .from(cards)
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .get();
      if (!owned) {
        return NextResponse.json({ error: "Card not found" }, { status: 404 });
      }
      const result = recordCardSale(db, id, bodyResult.data);
      incrementFeatureUsage(db, "sale_logged", userId);

    return NextResponse.json(
      {
        sale: result.sale,
        remainingQuantity: result.remainingQuantity,
        archived: result.archived,
        deleted: false,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "CARD_NOT_FOUND") {
        return NextResponse.json({ error: "Card not found" }, { status: 404 });
      }
      if (error.message.startsWith("Cannot sell ")) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }
    logger.error("api/cards/[id]/sell", "POST failed", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}, "api/cards/[id]/sell");
