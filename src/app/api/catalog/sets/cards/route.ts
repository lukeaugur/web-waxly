import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { searchCatalogCards } from "@/lib/setCatalog";
import { CATEGORIES, type CardCategory } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const userId = await getRequestUserId(req);
  if (!userId) return unauthorizedResponse();

  const params = req.nextUrl.searchParams;
  const rawCat = params.get("category");
  const category =
    rawCat && (CATEGORIES as readonly string[]).includes(rawCat)
      ? (rawCat as CardCategory)
      : undefined;
  const setId = params.get("setId") ?? undefined;
  const setName = params.get("setName") ?? undefined;
  const query = params.get("q") ?? undefined;
  const limitParam = Number.parseInt(params.get("limit") ?? "25", 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 25;

  const db = getDb();
  const cards = searchCatalogCards(db, { category, setId, setName, query, limit });
  return NextResponse.json({ cards });
}
