import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { assertOwnedCollectionId, InvalidCollectionError } from "@/lib/cardMutations";
import { logger } from "@/lib/logger";
import { removeCardPhotoFiles } from "@/lib/photos";
import { syncSingleCardPrice } from "@/lib/priceSync";
import { incrementFeatureUsage } from "@/lib/usageStats";
import {
  createCardSchema,
  extractPromotedCardColumns,
  parseCardAttributes,
  resolveCostBasisSource,
} from "@/lib/validation";

const updateCardSchema = createCardSchema.partial();

export const GET = withAuth(
  async (_request, userId, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const db = getDb();
    const card = db
      .select()
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .get();
    if (!card) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const snapshots = db
      .select()
      .from(priceSnapshots)
      .where(eq(priceSnapshots.cardId, id))
      .orderBy(asc(priceSnapshots.recordedAt))
      .all();

    return NextResponse.json({ card, snapshots });
  },
  "api/cards/[id]"
);

export const PATCH = withAuth(
  async (request, userId, context: { params: Promise<{ id: string }> }) => {
    try {
    const { id } = await context.params;
    const db = getDb();
    const existing = db
      .select()
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .get();
    if (!existing) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.collectionId !== undefined) {
      try {
        assertOwnedCollectionId(db, userId, data.collectionId);
      } catch (err) {
        if (err instanceof InvalidCollectionError) {
          return NextResponse.json({ error: err.message }, { status: 400 });
        }
        throw err;
      }
    }
    if (data.status === "sold" && existing.status !== "sold") {
      return NextResponse.json(
        { error: "Use POST /api/cards/[id]/sell to mark cards as sold." },
        { status: 400 }
      );
    }
    const now = Date.now();
    const mergedAttributes =
      data.attributes !== undefined
        ? (() => {
            const existingAttrs = parseCardAttributes(existing.attributes);
            const next: Record<string, unknown> = { ...data.attributes };
            const existingImageUrl =
              existing.imageUrl ||
              (typeof existingAttrs.imageUrl === "string" ? existingAttrs.imageUrl : null);
            if (!next.imageUrl && existingImageUrl) {
              next.imageUrl = existingImageUrl;
            }
            if (!next.externalId && typeof existingAttrs.externalId === "string") {
              next.externalId = existingAttrs.externalId;
            }
            if (!next.setCode && typeof existingAttrs.setCode === "string") {
              next.setCode = existingAttrs.setCode;
            }
            return next;
          })()
        : undefined;
    const updatedValues = {
      ...(data.collectionId !== undefined ? { collectionId: data.collectionId } : {}),
      ...(data.category !== undefined ? { category: data.category } : {}),
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.setName !== undefined ? { setName: data.setName } : {}),
      ...(data.cardNumber !== undefined ? { cardNumber: data.cardNumber } : {}),
      ...(data.year !== undefined ? { year: data.year } : {}),
      ...(data.condition !== undefined ? { condition: data.condition } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.quantity !== undefined ? { quantity: data.quantity } : {}),
      ...(data.costBasisCents !== undefined
        ? {
            costBasisCents: data.costBasisCents,
            costBasisSource:
              data.costBasisSource === undefined &&
              data.costBasisCents === 0 &&
              existing.costBasisSource === "pulled"
                ? "pulled"
                : resolveCostBasisSource(data.costBasisCents, data.costBasisSource),
          }
        : data.costBasisSource !== undefined
          ? { costBasisSource: data.costBasisSource }
          : {}),
      ...(data.marketValueCents !== undefined
        ? {
            marketValueCents: data.marketValueCents,
            athCents: Math.max(existing.athCents ?? 0, data.marketValueCents),
          }
        : {}),
      ...(data.listedPriceCents !== undefined ? { listedPriceCents: data.listedPriceCents } : {}),
      ...(data.priceLocked !== undefined ? { priceLocked: data.priceLocked } : {}),
      ...(mergedAttributes !== undefined
        ? {
            attributes: JSON.stringify(mergedAttributes),
            ...extractPromotedCardColumns(mergedAttributes),
          }
        : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      updatedAt: now,
    };

    db.transaction((tx) => {
      tx.update(cards)
        .set(updatedValues)
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .run();

      if (
        data.marketValueCents !== undefined &&
        data.marketValueCents !== existing.marketValueCents
      ) {
        tx.insert(priceSnapshots)
          .values({
            id: randomUUID(),
            cardId: id,
            marketValueCents: data.marketValueCents,
            source: "manual",
            recordedAt: now,
          })
          .run();
      }
    });

    const updated = db.select().from(cards).where(eq(cards.id, id)).get();
    const editSource = request.headers.get("x-waxly-edit-source");
    if (
      (editSource === "inline-qty" || editSource === "inline-both") &&
      data.quantity !== undefined &&
      data.quantity !== existing.quantity
    ) {
      incrementFeatureUsage(db, "inline_qty_edit", userId);
    }
    if (
      (editSource === "inline-cost" || editSource === "inline-both") &&
      data.costBasisCents !== undefined &&
      data.costBasisCents !== existing.costBasisCents
    ) {
      incrementFeatureUsage(db, "inline_cost_edit", userId);
    }
    const identityChanged =
      (data.name !== undefined && data.name !== existing.name) ||
      (data.setName !== undefined && data.setName !== existing.setName) ||
      (data.cardNumber !== undefined && data.cardNumber !== existing.cardNumber) ||
      (data.condition !== undefined && data.condition !== existing.condition);
    if (updated && !updated.priceLocked && identityChanged) {
      void syncSingleCardPrice(db, id, { userId, force: true }).catch(() => undefined);
    }
    return NextResponse.json({ card: updated });
  } catch (error) {
    logger.error("api/cards/[id]", "PATCH failed", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}, "api/cards/[id]");

export const DELETE = withAuth(
  async (_request, userId, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const db = getDb();
    const existing = db
      .select()
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .get();
    if (!existing) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }
    db.delete(cards).where(and(eq(cards.id, id), eq(cards.userId, userId))).run();
    removeCardPhotoFiles(id);
    return NextResponse.json({ ok: true });
  },
  "api/cards/[id]"
);
