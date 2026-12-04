import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { parseJsonRequest, withAuth } from "@/lib/authContext";
import { getPublicSettingsSnapshot, upsertSettings } from "@/lib/settings";
import { updateSettingsSchema } from "@/lib/validation";

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  return NextResponse.json({ settings: getPublicSettingsSnapshot(db, userId) });
}, "api/settings");

export const PUT = withAuth(async (request, userId) => {
  const jsonResult = await parseJsonRequest(request);
  if (!jsonResult.ok) return jsonResult.response;
  const parsed = updateSettingsSchema.safeParse(jsonResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid settings payload", details: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }

  const db = getDb();
  const settings = upsertSettings(db, parsed.data, userId);
  return NextResponse.json({ settings });
}, "api/settings");

export { PUT as PATCH };
