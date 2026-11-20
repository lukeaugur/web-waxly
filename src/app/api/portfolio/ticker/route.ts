import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { buildPriceTickerItems } from "@/lib/tickerAndAth";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const allCards = db
    .select({
      id: cards.id,
      name: cards.name,
      marketValueCents: cards.marketValueCents,
    })
    .from(cards)
    .all();

  const allSnapshots = db
    .select({
      cardId: priceSnapshots.cardId,
      marketValueCents: priceSnapshots.marketValueCents,
      recordedAt: priceSnapshots.recordedAt,
    })
    .from(priceSnapshots)
    .orderBy(asc(priceSnapshots.recordedAt))
    .all();

  const items = buildPriceTickerItems(allCards, allSnapshots);
  return NextResponse.json({ items });
}
