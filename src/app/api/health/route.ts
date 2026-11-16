import { NextResponse } from "next/server";
import { count } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const [{ value: cardCount }] = db.select({ value: count() }).from(cards).all();
  return NextResponse.json({ ok: true, cardCount });
}
