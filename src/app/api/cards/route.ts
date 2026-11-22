import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, isNull, like, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { logger } from "@/lib/logger";
import { incrementFeatureUsage } from "@/lib/usageStats";
import {
  CARD_STATUSES,
  CATEGORIES,
  CONDITIONS,
  createCardSchema,
  type CardCategory,
  type CardCondition,
  type CardStatus,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const category = searchParams.get("category")?.trim() || "";
  const condition = searchParams.get("condition")?.trim() || "";
  const status = searchParams.get("status")?.trim() || "";
  const collectionId = searchParams.get("collectionId")?.trim() || "";

  const filters: SQL[] = [];

  if (category && category !== "all" && (CATEGORIES as readonly string[]).includes(category)) {
    filters.push(eq(cards.category, category as CardCategory));
  }
  if (condition && condition !== "all" && (CONDITIONS as readonly string[]).includes(condition)) {
    filters.push(eq(cards.condition, condition as CardCondition));
  }
  if (status && status !== "all" && (CARD_STATUSES as readonly string[]).includes(status)) {
    filters.push(eq(cards.status, status as CardStatus));
  }
  if (collectionId === "unassigned") {
    filters.push(isNull(cards.collectionId));
  } else if (collectionId && collectionId !== "all") {
    filters.push(eq(cards.collectionId, collectionId));
  }
  if (q) {
    const pattern = `%${q}%`;
    const searchCond = or(
      like(cards.name, pattern),
      like(cards.setName, pattern),
      like(cards.attributes, pattern),
      like(cards.notes, pattern)
    );
    if (searchCond) filters.push(searchCond);
  }

  const limitParam = Number(searchParams.get("limit") || 0);
  const offsetParam = Math.max(0, Number(searchParams.get("offset") || 0));

  const db = getDb();
  const query = db.select().from(cards);
  const baseQuery = (
    filters.length > 0 ? query.where(and(...filters)) : query
  ).orderBy(desc(cards.updatedAt));

  const rows =
    Number.isFinite(limitParam) && limitParam > 0
      ? baseQuery.limit(Math.min(500, limitParam)).offset(offsetParam).all()
      : baseQuery.all();

  return NextResponse.json({ cards: rows });
}

export async function POST(request: Request) {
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
    const id = randomUUID();
    const db = getDb();

    const newCard = {
      id,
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
      priceLocked: data.priceLocked,
      attributes: JSON.stringify(data.attributes ?? {}),
      notes: data.notes,
      createdAt: now,
      updatedAt: now,
    };

    db.insert(cards).values(newCard).run();
    db.insert(priceSnapshots)
      .values({
        id: randomUUID(),
        cardId: id,
        marketValueCents: data.marketValueCents,
        source: "manual",
        recordedAt: now,
      })
      .run();

    incrementFeatureUsage(db, "card_add_manual");
    return NextResponse.json({ card: newCard }, { status: 201 });
  } catch (error) {
    logger.error("api/cards", "POST failed", error);
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
