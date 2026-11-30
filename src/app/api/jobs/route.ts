import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { preindexInstalledCatalogEmbeddings } from "@/lib/clipMatcher";
import {
  completeJob,
  createJob,
  failJob,
  listRecentJobs,
  updateJobProgress,
} from "@/lib/jobQueue";
import { runDailyPriceSync } from "@/lib/priceSync";

const enqueueJobSchema = z.object({
  type: z.enum(["price_sync", "clip_preindex"]),
  force: z.boolean().optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const db = getDb();
  return NextResponse.json({ jobs: listRecentJobs(db, 20, userId) });
}

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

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
        if (parsed.data.type === "price_sync") {
          const result = await runDailyPriceSync(db, { force: parsed.data.force });
          completeJob(db, job.id, result);
        } else {
          const result = await preindexInstalledCatalogEmbeddings(db, {
            limit: parsed.data.limit ?? 200,
          });
          completeJob(db, job.id, result);
        }
      } catch (err) {
        failJob(db, job.id, err);
      }
    })();
  });

  return NextResponse.json({ job }, { status: 202 });
}
