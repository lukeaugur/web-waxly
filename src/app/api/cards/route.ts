import { randomUUID } from "node:crypto";
import { and, eq, notInArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { queryCardsPage } from "@/lib/cardsQuery";
import { findMatchingCard } from "@/lib/duplicates";
import { logger } from "@/lib/logger";
import { learnCardIntoCatalog } from "@/lib/setCatalog";
import { syncSingleCardPrice } from "@/lib/priceSync";
import { incrementFeatureUsage } from "@/lib/usageStats";
import {
  createCardSchema,
  extractPromotedCardColumns,
  NON_OWNED_STATUSES,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (request, userId) => {
  const { searchParams } = new URL(request.url);
  const db = getDb();
  const result = queryCardsPage(db, {
    userId,
    q: searchParams.get("q") ?? "",
    category: searchParams.get("category") ?? "",
    condition: searchParams.get("condition") ?? "",
    status: searchParams.get("status") ?? "",
    collectionId: searchParams.get("collectionId") ?? "",
    sort: searchParams.get("sort") ?? "recent",
    limit: Number(searchParams.get("limit") || 0),
    offset: Number(searchParams.get("offset") || 0),
  });

  return NextResponse.json(result);
}, "api/cards");

export const POST = withAuth(async (request, userId) => {
  try {
    const body = await request.json();
    const parsed = createCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = Date.now();
    const db = getDb();

    if (data.status !== "wanted" && data.status !== "sold") {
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
        },
        existingCandidates
      );
      if (duplicate) {
        const nextQuantity = duplicate.quantity + data.quantity;
        const updatedCard = db.transaction((tx) => {
          return tx
            .update(cards)
            .set({
              quantity: nextQuantity,
              updatedAt: now,
            })
            .where(and(eq(cards.id, duplicate.id), eq(cards.userId, userId)))
            .returning()
            .get();
        });
        return NextResponse.json({ card: updatedCard, merged: true }, { status: 200 });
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
      marketValueCents: data.marketValueCents,
      athCents: data.marketValueCents,
      priceLocked: data.priceLocked,
      attributes: JSON.stringify(data.attributes ?? {}),
      ...extractPromotedCardColumns(data.attributes),
      notes: data.notes,
      createdAt: now,
      updatedAt: now,
    };

    db.transaction((tx) => {
      tx.insert(cards).values(newCard).run();
      tx.insert(priceSnapshots)
        .values({
          id: randomUUID(),
          cardId: id,
          marketValueCents: data.marketValueCents,
          source: "manual",
          recordedAt: now,
        })
        .run();
    });

    learnCardIntoCatalog(db, {
      category: data.category,
      setName: data.setName,
      year: data.year,
      name: data.name,
      cardNumber: data.cardNumber,
      marketValueCents: data.marketValueCents,
    });
    incrementFeatureUsage(db, "card_add_manual", userId);
    if (!data.priceLocked && data.marketValueCents === 0) {
      void syncSingleCardPrice(db, id, { userId, force: false }).catch(() => undefined);
    }
    return NextResponse.json({ card: newCard }, { status: 201 });
  } catch (error) {
    logger.error("api/cards", "POST failed", error);
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}, "api/cards");
