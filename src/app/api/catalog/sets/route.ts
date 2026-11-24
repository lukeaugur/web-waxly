import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { catalogSets } from "@/db/schema";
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
import { CATEGORIES, type CardCategory } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const db = getDb();
  const params = req.nextUrl.searchParams;
  const rawCat = params.get("category");
  const category =
    rawCat && (CATEGORIES as readonly string[]).includes(rawCat)
      ? (rawCat as CardCategory)
      : undefined;
  const query = params.get("q") ?? undefined;
  const installedOnly = params.get("installedOnly") === "true";
  const limitParam = Number.parseInt(params.get("limit") ?? "60", 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 60;

  const sets = searchCatalogSets(db, { category, query, installedOnly, limit });
  const totalCount = db.select({ id: catalogSets.id }).from(catalogSets).all().length;
  const installedCount = db
    .select({ id: catalogSets.id })
    .from(catalogSets)
    .where(eq(catalogSets.installed, true))
    .all().length;
  const sportsDirectoryAvailable = Boolean(
    getEffectiveSetting(db, "tradingcardapi_api_key").value.trim()
  );

  return NextResponse.json({ sets, totalCount, installedCount, sportsDirectoryAvailable });
}

export async function POST(req: NextRequest) {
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
    const tradingCardApiKey = getEffectiveSetting(db, "tradingcardapi_api_key").value;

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
      const result = await installCatalogSet(db, data.setId, fetch, { tradingCardApiKey });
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
          await installCatalogSet(db, s.id, fetch, { tradingCardApiKey });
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
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id || !id.trim()) {
    return NextResponse.json({ error: "Set id is required" }, { status: 400 });
  }
  const db = getDb();
  uninstallCatalogSet(db, id.trim());
  return NextResponse.json({ ok: true });
}
