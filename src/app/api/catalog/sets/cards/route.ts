import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { ensureCatalogSetCached, searchCatalogCards } from "@/lib/setCatalog";
import { getEffectiveSetting } from "@/lib/settings";
import { categorySlugSchema, type CardCategory } from "@/lib/validation";

export const GET = withAuth(async (req: NextRequest, userId) => {
  const params = req.nextUrl.searchParams;
  const rawCat = params.get("category");
  const parsedCat = rawCat ? categorySlugSchema.safeParse(rawCat) : null;
  const category = parsedCat?.success ? (parsedCat.data as CardCategory) : undefined;
  const setId = params.get("setId") ?? undefined;
  const setName = params.get("setName") ?? undefined;
  const query = params.get("q") ?? undefined;
  const autoCache = params.get("autoCache") === "true";
  const forceRefresh = params.get("refresh") === "true";
  const limitParam = Number.parseInt(params.get("limit") ?? "25", 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 25;

  const db = getDb();
  if (setId && autoCache) {
    const tradingCardApiKey = getEffectiveSetting(db, "tradingcardapi_api_key", userId).value;
    await ensureCatalogSetCached(db, setId, fetch, { tradingCardApiKey, forceRefresh }).catch(
      () => null
    );
  }
  const cards = searchCatalogCards(db, { category, setId, setName, query, limit });
  return NextResponse.json({ cards });
}, "api/catalog/sets/cards");
