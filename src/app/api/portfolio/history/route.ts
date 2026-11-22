import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getOrBackfillPortfolioHistory } from "@/lib/portfolioHistory";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const history = getOrBackfillPortfolioHistory(db);
  return NextResponse.json({ history });
}
