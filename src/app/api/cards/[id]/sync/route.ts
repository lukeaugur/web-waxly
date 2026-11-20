import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { syncSingleCardPrice } from "@/lib/priceSync";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(cards).where(eq(cards.id, id)).get();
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
