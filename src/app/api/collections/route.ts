import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { collections } from "@/db/schema";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { createCollectionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const db = getDb();
  const rows = db
    .select()
    .from(collections)
    .where(eq(collections.userId, userId))
    .orderBy(asc(collections.name))
    .all();
  return NextResponse.json({ collections: rows });
}

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const parsed = createCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const now = Date.now();
    const newCol = {
      id: randomUUID(),
      userId,
      name: parsed.data.name,
      type: parsed.data.type,
      description: parsed.data.description,
      createdAt: now,
    };

    const db = getDb();
    db.insert(collections).values(newCol).run();
    return NextResponse.json({ collection: newCol }, { status: 201 });
  } catch (error) {
    logger.error("api/collections", "POST failed", error);
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
