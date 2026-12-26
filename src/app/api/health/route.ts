import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    db.get(sql`SELECT 1`);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.error("api/health", "Database health check failed", error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
