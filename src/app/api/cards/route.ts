import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { upsertOwnedCard } from "@/lib/cardMutations";
import { queryCardsPage } from "@/lib/cardsQuery";
import { logger } from "@/lib/logger";
import { learnCardIntoCatalog } from "@/lib/setCatalog";
import { syncSingleCardPrice } from "@/lib/priceSync";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { createCardSchema } from "@/lib/validation";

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
    const db = getDb();
    const { card, merged } = upsertOwnedCard(db, userId, data);

    if (merged) {
      return NextResponse.json({ card, merged: true }, { status: 200 });
    }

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
      void syncSingleCardPrice(db, card.id, { userId, force: false }).catch(() => undefined);
    }
    return NextResponse.json({ card }, { status: 201 });
  } catch (error) {
    logger.error("api/cards", "POST failed", error);
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}, "api/cards");
