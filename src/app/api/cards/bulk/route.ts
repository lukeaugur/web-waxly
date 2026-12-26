import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { assertOwnedCollectionId, InvalidCollectionError } from "@/lib/cardMutations";
import { removeCardPhotoFiles } from "@/lib/photos";
import { syncSingleCardPrice } from "@/lib/priceSync";
import { bulkCardsSchema } from "@/lib/validation";

function bulkUpdateCards(
  db: ReturnType<typeof getDb>,
  userId: string,
  cardIds: string[],
  patch: Partial<typeof cards.$inferInsert>
) {
  return db.transaction((tx) =>
    tx
      .update(cards)
      .set(patch)
      .where(and(eq(cards.userId, userId), inArray(cards.id, cardIds)))
      .run()
  );
}

export const POST = withAuth(async (request, userId) => {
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
    if (status === "sold") {
      return NextResponse.json(
        { error: "Use POST /api/cards/[id]/sell to mark cards as sold." },
        { status: 400 }
      );
    }
    const db = getDb();
    const now = Date.now();
    if (collectionId !== undefined && collectionId !== null) {
      try {
        assertOwnedCollectionId(db, userId, collectionId);
      } catch (err) {
        if (err instanceof InvalidCollectionError) {
          return NextResponse.json({ error: err.message }, { status: 400 });
        }
        throw err;
      }
    }

    if (action === "edit") {
      const patch: Partial<typeof cards.$inferInsert> = { updatedAt: now };
      let hasChange = false;
      if (collectionId !== undefined) {
        patch.collectionId = collectionId;
        hasChange = true;
      }
      if (condition !== undefined) {
        patch.condition = condition;
        hasChange = true;
      }
      if (status !== undefined) {
        patch.status = status;
        hasChange = true;
      }
      if (!hasChange) {
        return NextResponse.json(
          { error: "Provide at least one field to update" },
          { status: 400 }
        );
      }
      const result = bulkUpdateCards(db, userId, cardIds, patch);
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    if (action === "move") {
      if (collectionId === undefined) {
        return NextResponse.json({ error: "collectionId is required for move" }, { status: 400 });
      }
      const result = bulkUpdateCards(db, userId, cardIds, { collectionId, updatedAt: now });
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    if (action === "condition") {
      if (!condition) {
        return NextResponse.json({ error: "condition is required" }, { status: 400 });
      }
      const result = bulkUpdateCards(db, userId, cardIds, { condition, updatedAt: now });
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    if (action === "status") {
      if (!status) {
        return NextResponse.json({ error: "status is required" }, { status: 400 });
      }
      const result = bulkUpdateCards(db, userId, cardIds, { status, updatedAt: now });
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    if (action === "delete") {
      const owned = db
        .select({ id: cards.id })
        .from(cards)
        .where(and(eq(cards.userId, userId), inArray(cards.id, cardIds)))
        .all()
        .map((r) => r.id);
      const result = db.transaction((tx) =>
        tx
          .delete(cards)
          .where(and(eq(cards.userId, userId), inArray(cards.id, owned)))
          .run()
      );
      for (const id of owned) {
        removeCardPhotoFiles(id);
      }
      return NextResponse.json({ ok: true, affected: result.changes });
    }

    // action === "sync"
    const owned = db
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.userId, userId), inArray(cards.id, cardIds)))
      .all()
      .map((r) => r.id);
    let updated = 0;
    let preserved = 0;
    let noData = 0;
    let errors = 0;

    for (const id of owned) {
      try {
        const res = await syncSingleCardPrice(db, id, { userId });
        if (res.status === "updated") updated++;
        else if (res.status === "preserved") preserved++;
        else if (res.status === "no_data") noData++;
        else errors++;
      } catch {
        errors++;
      }
    }

    return NextResponse.json({ ok: true, updated, preserved, noData, errors });
  } catch (error) {
    logger.error("api/cards/bulk", "POST failed", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}, "api/cards/bulk");
