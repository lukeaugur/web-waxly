import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { getOrBackfillPortfolioHistory } from "@/lib/portfolioHistory";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  const history = getOrBackfillPortfolioHistory(db, Date.now(), userId);
  return NextResponse.json({ history });
}, "api/portfolio/history");
