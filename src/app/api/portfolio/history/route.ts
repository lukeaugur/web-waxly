import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { getOrBackfillPortfolioHistory } from "@/lib/portfolioHistory";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const db = getDb();
  const history = getOrBackfillPortfolioHistory(db, Date.now(), userId);
  return NextResponse.json({ history });
}
