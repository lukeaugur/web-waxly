import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { recordCardSale, SaleDomainError } from "@/lib/sales";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { sellCardSchema } from "@/lib/validation";

export const POST = withAuth(
  async (request, userId, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const bodyResult = await parseValidatedBody(request, sellCardSchema);
    if (!bodyResult.ok) return bodyResult.response;

    try {
      const db = getDb();
      const result = recordCardSale(db, id, bodyResult.data, Date.now(), userId);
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
      if (error instanceof SaleDomainError) {
        const status = error.code === "CARD_NOT_FOUND" ? 404 : 400;
        return NextResponse.json({ error: error.message }, { status });
      }
      logger.error("api/cards/[id]/sell", "POST failed", error);
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
  },
  "api/cards/[id]/sell"
);
