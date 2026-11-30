import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { queryCardsPage } from "@/lib/cardsQuery";
import { logger } from "@/lib/logger";
import { learnCardIntoCatalog } from "@/lib/setCatalog";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { createCardSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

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
}

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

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

    learnCardIntoCatalog(db, {
      category: data.category,
      setName: data.setName,
      year: data.year,
      name: data.name,
      cardNumber: data.cardNumber,
      marketValueCents: data.marketValueCents,
    });
    incrementFeatureUsage(db, "card_add_manual", userId);
    return NextResponse.json({ card: newCard }, { status: 201 });
  } catch (error) {
    logger.error("api/cards", "POST failed", error);
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
