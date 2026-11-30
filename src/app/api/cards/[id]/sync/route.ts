import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { syncSingleCardPrice } from "@/lib/priceSync";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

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

  const result = await syncSingleCardPrice(db, id);
  const updatedCard = db.select().from(cards).where(eq(cards.id, id)).get();
  const snapshots = db
    .select()
    .from(priceSnapshots)
    .where(eq(priceSnapshots.cardId, id))
    .orderBy(asc(priceSnapshots.recordedAt))
    .all();

  return NextResponse.json({
    status: result.status,
    marketValueCents: result.marketValueCents,
    card: updatedCard,
    snapshots,
  });
}
