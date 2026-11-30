import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { runDailyPriceSync } from "@/lib/priceSync";
import { getPublicSettingsSnapshot } from "@/lib/settings";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolioHistory";
import { compactOldPriceSnapshots } from "@/lib/snapshots";
import { incrementFeatureUsage } from "@/lib/usageStats";

export const POST = withAuth(async (request, userId) => {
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
  const summary = await runDailyPriceSync(db, { force, batchSize, userId });
  if (!summary.skipped) {
    compactOldPriceSnapshots(db);
  }
  upsertTodayPortfolioSnapshot(db, undefined, userId);
  incrementFeatureUsage(db, "price_sync", userId);
  const settings = getPublicSettingsSnapshot(db, userId);
  return NextResponse.json({ summary, settings });
}, "api/pricing/sync");
