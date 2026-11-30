import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import {
  csvPresetDeleteSchema,
  csvPresetInputSchema,
  deleteCsvMappingPreset,
  getCsvMappingPresets,
  saveCsvMappingPreset,
} from "@/lib/csvPresets";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const { searchParams } = new URL(request.url);
  const directionParam = searchParams.get("direction");
  const direction =
    directionParam === "import" || directionParam === "export"
      ? directionParam
      : undefined;

  const db = getDb();
  const presets = getCsvMappingPresets(db, direction, userId);
  return NextResponse.json({ presets });
}

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const parsed = csvPresetInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const db = getDb();
    const result = saveCsvMappingPreset(db, parsed.data, userId);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    logger.error("api/import/csv/presets", "POST failed", error);
    return NextResponse.json({ error: "Failed to save preset" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const parsed = csvPresetDeleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Missing preset id" }, { status: 400 });
    }

    const db = getDb();
    const presets = deleteCsvMappingPreset(db, parsed.data.id, userId);
    return NextResponse.json({ presets });
  } catch (error) {
    logger.error("api/import/csv/presets", "DELETE failed", error);
    return NextResponse.json({ error: "Failed to delete preset" }, { status: 400 });
  }
}
