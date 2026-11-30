import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { runDailyPriceSync } from "@/lib/priceSync";
import { getPublicSettingsSnapshot } from "@/lib/settings";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolioHistory";
import { compactOldPriceSnapshots } from "@/lib/snapshots";
import { incrementFeatureUsage } from "@/lib/usageStats";

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    let force = false;
    let batchSize: number | undefined;
    try {
      const body = (await request.json()) as { force?: boolean; batchSize?: number };
      force = Boolean(body?.force);
      if (typeof body?.batchSize === "number" && Number.isFinite(body.batchSize)) {
        batchSize = Math.max(1, Math.min(200, Math.floor(body.batchSize)));
      }
    } catch {
      // Empty body is fine
    }

    const db = getDb();
    const summary = await runDailyPriceSync(db, { force, batchSize });
    if (!summary.skipped) {
      compactOldPriceSnapshots(db);
    }
    upsertTodayPortfolioSnapshot(db);
    incrementFeatureUsage(db, "price_sync");
    const settings = getPublicSettingsSnapshot(db);
    return NextResponse.json({ summary, settings });
  } catch (error) {
    logger.error("api/pricing/sync", "POST failed", error);
    return NextResponse.json({ error: "Failed to run price sync" }, { status: 500 });
  }
}
