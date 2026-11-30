import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { collections } from "@/db/schema";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { createCollectionSchema } from "@/lib/validation";

const updateCollectionSchema = createCollectionSchema.partial();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const db = getDb();
    const existing = db
      .select()
      .from(collections)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .get();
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

    db.update(collections)
      .set(parsed.data)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .run();
    const updated = db
      .select()
      .from(collections)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .get();
    return NextResponse.json({ collection: updated });
  } catch (error) {
    logger.error("api/collections/[id]", "PATCH failed", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const { id } = await context.params;
  const db = getDb();
  const existing = db
    .select()
    .from(collections)
    .where(and(eq(collections.id, id), eq(collections.userId, userId)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Collection not found" }, { status: 404 });
  }

  db.delete(collections)
    .where(and(eq(collections.id, id), eq(collections.userId, userId)))
    .run();
  return NextResponse.json({ ok: true });
}
