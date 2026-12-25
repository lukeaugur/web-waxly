import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { runMissingImagesBackfill } from "@/lib/images/backfill";
import {
  cancelJob,
  completeJob,
  createJob,
  failJob,
  isJobCancelled,
  listRecentJobs,
  updateJobProgress,
} from "@/lib/jobQueue";
import { runDailyPriceSync } from "@/lib/priceSync";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolioHistory";
import { getImageConfidenceThreshold } from "@/lib/settings";
import { incrementFeatureUsage } from "@/lib/usageStats";

const enqueueJobSchema = z.object({
  type: z.enum(["price_sync", "images_backfill"]),
  force: z.boolean().optional(),
  batchSize: z.number().int().min(0).max(500).optional(),
  cardIds: z.array(z.string().min(1)).max(200).optional(),
});

const patchJobSchema = z.object({
  id: z.string().min(1),
  action: z.literal("cancel"),
});

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  return NextResponse.json({ jobs: listRecentJobs(db, 20, userId) });
}, "api/jobs");

export const POST = withAuth(async (request, userId) => {
  const body = await request.json().catch(() => ({}));
  const parsed = enqueueJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid job payload" }, { status: 400 });
  }

  const db = getDb();
  const job = createJob(db, parsed.data.type, 0, userId);

  // Run asynchronously after returning 202 so HTTP requests never time out on large vaults
  queueMicrotask(() => {
    void (async () => {
      try {
        updateJobProgress(db, job.id, 0);
        const shouldCancel = () => isJobCancelled(db, job.id);
        const result =
          parsed.data.type === "images_backfill"
            ? await runMissingImagesBackfill(db, {
                userId,
                batchSize: parsed.data.batchSize ?? 0,
                cardIds: parsed.data.cardIds,
                minConfidenceScore: getImageConfidenceThreshold(db, userId),
                shouldCancel,
                onProgress: (processed, total) => {
                  updateJobProgress(db, job.id, processed, total);
                },
              })
            : await runDailyPriceSync(db, {
                force: parsed.data.force,
                batchSize: parsed.data.batchSize ?? 0,
                cardIds: parsed.data.cardIds,
                userId,
                shouldCancel,
                onProgress: (checked, total) => {
                  updateJobProgress(db, job.id, checked, total);
                },
              });
        if (shouldCancel()) return;
        if (parsed.data.type === "price_sync") {
          upsertTodayPortfolioSnapshot(db, undefined, userId);
          incrementFeatureUsage(db, "price_sync", userId);
        }
        completeJob(db, job.id, result);
      } catch (err) {
        failJob(db, job.id, err);
      }
    })();
  });

  return NextResponse.json({ job }, { status: 202 });
}, "api/jobs");

export const PATCH = withAuth(async (request, userId) => {
  const body = await request.json().catch(() => ({}));
  const parsed = patchJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid job action payload" }, { status: 400 });
  }

  const db = getDb();
  const updated = cancelJob(db, parsed.data.id, userId);
  if (!updated) {
    return NextResponse.json(
      { error: "Job not found or no longer running" },
      { status: 404 }
    );
  }
  return NextResponse.json({ job: updated });
}, "api/jobs");
