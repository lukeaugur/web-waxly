import { NextRequest, NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { catalogSets } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import {
  installCatalogSet,
  installOwnedCatalogSets,
  searchCatalogSets,
  setCatalogActionSchema,
  syncSetDirectory,
  uninstallCatalogSet,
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
  const limitParam = Number.parseInt(params.get("limit") ?? "60", 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 60;

  const sets = searchCatalogSets(db, { category, query, installedOnly, limit });
  const totalCount = db.select({ value: count() }).from(catalogSets).get()?.value ?? 0;
  const installedCount =
    db
      .select({ value: count() })
      .from(catalogSets)
      .where(eq(catalogSets.installed, true))
      .get()?.value ?? 0;
  const sportsDirectoryAvailable = Boolean(
    getEffectiveSetting(db, "tradingcardapi_api_key", userId).value.trim()
  );

  return NextResponse.json({
    sets,
    totalCount,
    installedCount,
    sportsDirectoryAvailable,
  });
}, "api/catalog/sets");

export const POST = withAuth(async (req: NextRequest, userId) => {
  try {
    const body = await req.json();
    const parsed = setCatalogActionSchema.safeParse(body);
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
        syncedCount += (await syncSetDirectory(db, "mtg")).syncedCount;
        syncedCount += (await syncSetDirectory(db, "pokemon")).syncedCount;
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

    if (data.action === "install") {
      const result = await installCatalogSet(db, data.setId, fetch, {
        tradingCardApiKey,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (data.action === "install-owned") {
      const result = await installOwnedCatalogSets(db, fetch, { tradingCardApiKey });
      return NextResponse.json({ ok: true, ...result });
    }

    if (data.action === "update-installed") {
      const installed = db
        .select()
        .from(catalogSets)
        .where(eq(catalogSets.installed, true))
        .all()
        .filter((s) => !s.isCustom);

      let updatedSets = 0;
      let failedSets = 0;
      for (const s of installed) {
        try {
          await installCatalogSet(db, s.id, fetch, {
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
  uninstallCatalogSet(db, id.trim());
  return NextResponse.json({ ok: true });
}, "api/catalog/sets");
