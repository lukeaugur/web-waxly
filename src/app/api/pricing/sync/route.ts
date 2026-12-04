import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { runDailyPriceSync } from "@/lib/priceSync";
import { getPublicSettingsSnapshot } from "@/lib/settings";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolioHistory";
import { incrementFeatureUsage } from "@/lib/usageStats";

const syncRequestSchema = z.object({
  force: z.boolean().optional(),
  batchSize: z.number().int().min(1).max(200).optional(),
});

export const POST = withAuth(async (request, userId) => {
  const rawBody = await request.json().catch(() => ({}));
  const parsed = syncRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sync request payload", issues: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }
  const force = Boolean(parsed.data.force);
  const batchSize = parsed.data.batchSize;

  const db = getDb();
  const summary = await runDailyPriceSync(db, { force, batchSize, userId });
  upsertTodayPortfolioSnapshot(db, undefined, userId);
  incrementFeatureUsage(db, "price_sync", userId);
  const settings = getPublicSettingsSnapshot(db, userId);
  return NextResponse.json({ summary, settings });
}, "api/pricing/sync");
