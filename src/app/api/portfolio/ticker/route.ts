import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { getRecentSnapshotsForTicker } from "@/lib/snapshots";
import { buildPriceTickerItems } from "@/lib/tickerAndAth";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  const allCards = db
    .select({
      id: cards.id,
      name: cards.name,
      marketValueCents: cards.marketValueCents,
    })
    .from(cards)
    .where(and(eq(cards.userId, userId), ne(cards.status, "sold")))
    .all();

  const recentSnapshots = getRecentSnapshotsForTicker(db);
  const items = buildPriceTickerItems(allCards, recentSnapshots);
  return NextResponse.json({ items });
}, "api/portfolio/ticker");
