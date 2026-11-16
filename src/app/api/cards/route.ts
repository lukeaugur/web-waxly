import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import { createCardSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim().toLowerCase() || "";
  const category = searchParams.get("category")?.trim() || "";
  const condition = searchParams.get("condition")?.trim() || "";

  const db = getDb();
  let rows = db.select().from(cards).orderBy(desc(cards.updatedAt)).all();

  if (category && category !== "all") {
    rows = rows.filter((r) => r.category === category);
  }
  if (condition && condition !== "all") {
    rows = rows.filter((r) => r.condition === condition);
  }
  if (q) {
    rows = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.setName.toLowerCase().includes(q) ||
        r.attributes.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ cards: rows });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = Date.now();
    const id = randomUUID();
    const db = getDb();

    const newCard = {
      id,
      collectionId: data.collectionId ?? null,
      category: data.category,
      name: data.name,
      setName: data.setName,
      cardNumber: data.cardNumber,
      year: data.year ?? null,
      condition: data.condition,
      quantity: data.quantity,
      costBasisCents: data.costBasisCents,
      marketValueCents: data.marketValueCents,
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

    return NextResponse.json({ card: newCard }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
