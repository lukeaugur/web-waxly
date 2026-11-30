import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { matchImageAgainstCatalog } from "@/lib/clipMatcher";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { CATEGORIES } from "@/lib/validation";

const clipRequestSchema = z.object({
  imageBase64: z.string().min(32).max(12_000_000),
  category: z.enum(CATEGORIES).optional(),
  topK: z.number().int().min(1).max(10).optional(),
});

export const POST = withAuth(async (request, userId) => {
  try {
    const body = await request.json();
    const parsed = clipRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid CLIP match payload" }, { status: 400 });
    }

    const db = getDb();
    const result = await matchImageAgainstCatalog(db, parsed.data.imageBase64, {
      category: parsed.data.category,
      topK: parsed.data.topK ?? 5,
    });

    incrementFeatureUsage(db, "card_scan_webcam", userId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "CLIP visual matching failed" },
      { status: 502 }
    );
  }
}, "api/scan/clip");
