import { NextResponse } from "next/server";
import { and, eq, notInArray } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { getRecentSnapshotsForTicker } from "@/lib/snapshots";
import { buildPriceTickerItems } from "@/lib/tickerAndAth";
import { NON_OWNED_STATUSES } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  const ownedCards = db
    .select({
      id: cards.id,
      name: cards.name,
      marketValueCents: cards.marketValueCents,
    })
    .from(cards)
    .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
    .all();

  if (ownedCards.length === 0) {
    return NextResponse.json({ items: [] });
  }

  const recentSnapshots = getRecentSnapshotsForTicker(
    db,
    Date.now(),
    ownedCards.map((c) => c.id)
  );
  const items = buildPriceTickerItems(ownedCards, recentSnapshots);
  return NextResponse.json({ items });
}, "api/portfolio/ticker");
