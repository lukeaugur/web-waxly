import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { fetchMtgSetCompletion } from "@/lib/setCompletion";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const setName = searchParams.get("setName")?.trim() || "";
  if (!setName) {
    return NextResponse.json({ error: "setName is required" }, { status: 400 });
  }

  try {
    const db = getDb();
    const mtgCards = db
      .select({
        name: cards.name,
        setName: cards.setName,
        cardNumber: cards.cardNumber,
      })
      .from(cards)
      .where(eq(cards.category, "mtg"))
      .all();

    const needle = setName.toLowerCase();
    const ownedInSet = mtgCards.filter(
      (c) =>
        c.setName.toLowerCase() === needle ||
        c.setName.toLowerCase().includes(needle)
    );

    const report = await fetchMtgSetCompletion(setName, ownedInSet);
    if (!report) {
      return NextResponse.json({ error: `Set "${setName}" not found on Scryfall` }, { status: 404 });
    }

    return NextResponse.json({ report });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute set completion" },
      { status: 500 }
    );
  }
}
