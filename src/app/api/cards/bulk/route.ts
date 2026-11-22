import { NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { logger } from "@/lib/logger";
import { removeCardPhotoFiles } from "@/lib/photos";
import { syncSingleCardPrice } from "@/lib/priceSync";
import { bulkCardsSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = bulkCardsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const { cardIds, action, collectionId, condition, status } = parsed.data;
    const db = getDb();
    const now = Date.now();

    if (action === "move") {
      if (collectionId === undefined) {
        return NextResponse.json({ error: "collectionId is required for move" }, { status: 400 });
      }
      const result = db.transaction((tx) =>
        tx
          .update(cards)
          .set({ collectionId, updatedAt: now })
          .where(inArray(cards.id, cardIds))
          .run()
      );
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    if (action === "condition") {
      if (!condition) {
        return NextResponse.json({ error: "condition is required" }, { status: 400 });
      }
      const result = db.transaction((tx) =>
        tx
          .update(cards)
          .set({ condition, updatedAt: now })
          .where(inArray(cards.id, cardIds))
          .run()
      );
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    if (action === "status") {
      if (!status) {
        return NextResponse.json({ error: "status is required" }, { status: 400 });
      }
      const result = db.transaction((tx) =>
        tx
          .update(cards)
          .set({ status, updatedAt: now })
          .where(inArray(cards.id, cardIds))
          .run()
      );
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    if (action === "delete") {
      const result = db.transaction((tx) =>
        tx.delete(cards).where(inArray(cards.id, cardIds)).run()
      );
      for (const id of cardIds) {
        removeCardPhotoFiles(id);
      }
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    // action === "sync"
    let updated = 0;
    let noData = 0;
    let errors = 0;

    for (const id of cardIds) {
      try {
        const res = await syncSingleCardPrice(db, id);
        if (res.status === "updated") updated++;
        else if (res.status === "no_data") noData++;
        else errors++;
      } catch {
        errors++;
      }
    }

    return NextResponse.json({ ok: true, updated, noData, errors });
  } catch (error) {
    logger.error("api/cards/bulk", "POST failed", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
