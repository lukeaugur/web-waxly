import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { InvalidCollectionError, upsertOwnedCard } from "@/lib/cardMutations";
import { queryCardsPage } from "@/lib/cardsQuery";
import { learnCardIntoCatalog } from "@/lib/setCatalog";
import { syncSingleCardPrice } from "@/lib/priceSync";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { createCardSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (request, userId) => {
  const { searchParams } = new URL(request.url);
  const db = getDb();
    const rawLimit = Number(searchParams.get("limit") || 0);
    const rawOffset = Number(searchParams.get("offset") || 0);
    const result = queryCardsPage(db, {
      userId,
      q: searchParams.get("q") ?? "",
      category: searchParams.get("category") ?? "",
      condition: searchParams.get("condition") ?? "",
      status: searchParams.get("status") ?? "",
      collectionId: searchParams.get("collectionId") ?? "",
      triage: searchParams.get("triage") ?? "",
      sort: searchParams.get("sort") ?? "recent",
      limit: Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 0,
      offset: Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0,
    });

  return NextResponse.json(result);
}, "api/cards");

export const POST = withAuth(async (request, userId) => {
  const bodyResult = await parseValidatedBody(request, createCardSchema);
  if (!bodyResult.ok) return bodyResult.response;

  const data = bodyResult.data;
  const db = getDb();
  let result: ReturnType<typeof upsertOwnedCard>;
  try {
    result = upsertOwnedCard(db, userId, data);
  } catch (err) {
    if (err instanceof InvalidCollectionError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
  const { card, merged } = result;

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
}, "api/cards");
