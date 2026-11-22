import { NextResponse } from "next/server";
import { ne } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { getRecentSnapshotsForTicker } from "@/lib/snapshots";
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
    .where(ne(cards.status, "sold"))
    .all();

  const recentSnapshots = getRecentSnapshotsForTicker(db);
  const items = buildPriceTickerItems(allCards, recentSnapshots);
  return NextResponse.json({ items });
}
