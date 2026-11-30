import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { recordCardSale } from "@/lib/sales";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { sellCardSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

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
    const owned = db
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .get();
    if (!owned) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }
    const result = recordCardSale(db, id, parsed.data);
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
}
