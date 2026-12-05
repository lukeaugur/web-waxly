import { NextRequest, NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { catalogSets } from "@/db/schema";
import { parseJsonRequest, withAuth } from "@/lib/authContext";
import {
  parseCustomCategoriesSetting,
  parseEnabledCategoriesSetting,
} from "@/lib/categories";
import {
  cacheCatalogSet,
  cacheOwnedCatalogSets,
  clearCachedCatalogSet,
  ensureSetDirectoryFresh,
  FREE_DIRECTORY_CATEGORIES,
  searchCatalogSets,
  setCatalogActionSchema,
  syncSetDirectory,
  upsertCustomCatalogSet,
} from "@/lib/setCatalog";
import { getEffectiveSetting } from "@/lib/settings";
import { categorySlugSchema, type CardCategory } from "@/lib/validation";

export const GET = withAuth(async (req: NextRequest, userId) => {
  const db = getDb();
  const params = req.nextUrl.searchParams;

  const rawCat = params.get("category");
  const parsedCat = rawCat ? categorySlugSchema.safeParse(rawCat) : null;
  const category = parsedCat?.success ? (parsedCat.data as CardCategory) : undefined;
  const query = params.get("q") ?? undefined;
  const installedOnly = params.get("installedOnly") === "true";
  const autoSync = params.get("autoSync") === "true";
  const limitParam = Number.parseInt(params.get("limit") ?? "120", 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 500) : 120;

  const tradingCardApiKey = getEffectiveSetting(db, "tradingcardapi_api_key", userId).value;
  const activeCategories = parseEnabledCategoriesSetting(
    getEffectiveSetting(db, "enabled_categories", userId).value
  );
  const customCategories = parseCustomCategoriesSetting(
    getEffectiveSetting(db, "custom_categories", userId).value
  );
  if (autoSync) {
    if (category) {
      await ensureSetDirectoryFresh(db, category, fetch, { tradingCardApiKey });
    } else {
      const targets =
        activeCategories.length > 0 ? activeCategories : [...FREE_DIRECTORY_CATEGORIES];
      for (const cat of targets) {
        await ensureSetDirectoryFresh(db, cat, fetch, { tradingCardApiKey });
      }
    }
  }

  const sets = searchCatalogSets(db, { category, query, installedOnly, limit });
  const totalCount = db.select({ value: count() }).from(catalogSets).get()?.value ?? 0;
  const installedCount =
    db
      .select({ value: count() })
      .from(catalogSets)
      .where(eq(catalogSets.installed, true))
      .get()?.value ?? 0;
  const sportsDirectoryAvailable = Boolean(tradingCardApiKey.trim());

  return NextResponse.json({
    sets,
    totalCount,
    installedCount,
    sportsDirectoryAvailable,
    activeCategories,
    customCategories,
  });
}, "api/catalog/sets");

export const POST = withAuth(async (req: NextRequest, userId) => {
  try {
    const jsonResult = await parseJsonRequest(req);
    if (!jsonResult.ok) return jsonResult.response;
    const parsed = setCatalogActionSchema.safeParse(jsonResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid catalog set request" },
        { status: 400 }
      );
    }

    const db = getDb();
    const data = parsed.data;
    const tradingCardApiKey = getEffectiveSetting(db, "tradingcardapi_api_key", userId).value;

    if (data.action === "sync-directory") {
      let syncedCount = 0;
      if (data.category) {
        const res = await syncSetDirectory(db, data.category, fetch, { tradingCardApiKey });
        syncedCount += res.syncedCount;
      } else {
        for (const cat of FREE_DIRECTORY_CATEGORIES) {
          syncedCount += (await syncSetDirectory(db, cat)).syncedCount;
        }
        if (tradingCardApiKey.trim()) {
          for (const sport of ["baseball", "basketball", "football"] as const) {
            syncedCount += (
              await syncSetDirectory(db, sport, fetch, { tradingCardApiKey })
            ).syncedCount;
          }
        }
      }
      return NextResponse.json({ ok: true, syncedCount });
    }

    if (data.action === "install" || data.action === "cache") {
      const result = await cacheCatalogSet(db, data.setId, fetch, {
        tradingCardApiKey,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (data.action === "install-owned" || data.action === "cache-owned") {
      const result = await cacheOwnedCatalogSets(db, fetch, { tradingCardApiKey });
      return NextResponse.json({ ok: true, ...result });
    }

    if (data.action === "update-installed" || data.action === "refresh-cached") {
      const cachedSets = db
        .select()
        .from(catalogSets)
        .where(eq(catalogSets.installed, true))
        .all()
        .filter((s) => !s.isCustom);

      let updatedSets = 0;
      let failedSets = 0;
      for (const s of cachedSets) {
        try {
          await cacheCatalogSet(db, s.id, fetch, {
            tradingCardApiKey,
          });
          updatedSets += 1;
        } catch {
          failedSets += 1;
        }
      }
      return NextResponse.json({ ok: true, updatedSets, failedSets });
    }

    // action === "create-custom"
    const result = upsertCustomCatalogSet(db, {
      category: data.category,
      setCode: data.setCode,
      name: data.name,
      releaseYear: data.releaseYear,
      cards: data.cards,
    });
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Catalog set operation failed" },
      { status: 400 }
    );
  }
}, "api/catalog/sets");

export const DELETE = withAuth(async (req: NextRequest) => {
  const id = req.nextUrl.searchParams.get("id");
  if (!id || !id.trim()) {
    return NextResponse.json({ error: "Set id is required" }, { status: 400 });
  }
  const db = getDb();
  clearCachedCatalogSet(db, id.trim());
  return NextResponse.json({ ok: true });
}, "api/catalog/sets");
