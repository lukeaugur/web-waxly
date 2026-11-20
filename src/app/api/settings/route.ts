import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { logger } from "@/lib/logger";
import { getPublicSettingsSnapshot, upsertSettings } from "@/lib/settings";
import { updateSettingsSchema } from "@/lib/validation";

export async function GET() {
  try {
    const db = getDb();
    return NextResponse.json({ settings: getPublicSettingsSnapshot(db) });
  } catch (error) {
    logger.error("api/settings", "GET failed", error);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings payload", details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const db = getDb();
    const settings = upsertSettings(db, parsed.data);
    return NextResponse.json({ settings });
  } catch (error) {
    logger.error("api/settings", "PUT failed", error);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
