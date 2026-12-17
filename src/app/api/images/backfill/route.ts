import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { runMissingImagesBackfill } from "@/lib/images/backfill";

const backfillRequestSchema = z.object({
  cardIds: z.array(z.string().min(1)).max(200).optional(),
  batchSize: z.number().int().min(1).max(200).optional(),
});

export const POST = withAuth(async (request, userId) => {
  const rawBody = await request.json().catch(() => ({}));
  const parsed = backfillRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid image backfill payload", issues: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }

  const db = getDb();
  const summary = await runMissingImagesBackfill(db, {
    userId,
    cardIds: parsed.data.cardIds,
    batchSize: parsed.data.batchSize,
  });
  return NextResponse.json({ summary });
}, "api/images/backfill");
