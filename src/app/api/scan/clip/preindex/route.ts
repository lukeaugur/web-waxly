import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { preindexInstalledCatalogEmbeddings } from "@/lib/clipMatcher";
import { CATEGORIES } from "@/lib/validation";

const preindexSchema = z.object({
  setId: z.string().trim().min(1).optional(),
  category: z.enum(CATEGORIES).optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

export const POST = withAuth(async (request) => {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = preindexSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid preindex payload" }, { status: 400 });
    }

    const db = getDb();
    const result = await preindexInstalledCatalogEmbeddings(db, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "CLIP pre-indexing failed" },
      { status: 502 }
    );
  }
}, "api/scan/clip/preindex");
