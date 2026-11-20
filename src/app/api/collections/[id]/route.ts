import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { collections } from "@/db/schema";
import { logger } from "@/lib/logger";
import { createCollectionSchema } from "@/lib/validation";

const updateCollectionSchema = createCollectionSchema.partial();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const existing = db.select().from(collections).where(eq(collections.id, id)).get();
    if (!existing) {
      return NextResponse.json({ error: "Collection not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    db.update(collections).set(parsed.data).where(eq(collections.id, id)).run();
    const updated = db.select().from(collections).where(eq(collections.id, id)).get();
    return NextResponse.json({ collection: updated });
  } catch (error) {
    logger.error("api/collections/[id]", "PATCH failed", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(collections).where(eq(collections.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Collection not found" }, { status: 404 });
  }

  db.delete(collections).where(eq(collections.id, id)).run();
  return NextResponse.json({ ok: true });
}
