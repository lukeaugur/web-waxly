import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { WaxlyDb } from "@/db";
import { appSettings } from "@/db/schema";
import { CSV_FIELDS, type CsvColumnMappingPair, type CsvExportColumn } from "./csv";

export const CSV_PRESETS_SETTING_KEY = "csv_mapping_presets";

const validFieldKeys = CSV_FIELDS.map((f) => f.key) as [string, ...string[]];

const importPairSchema = z.object({
  sourceHeader: z.string().trim().min(1).max(120),
  targetField: z.union([z.enum(validFieldKeys), z.literal("")]),
});

const exportColumnSchema = z.object({
  key: z.enum(validFieldKeys),
  header: z.string().trim().min(1).max(120),
});

export const csvPresetInputSchema = z.object({
  name: z.string().trim().min(1, "Preset name is required").max(60),
  direction: z.enum(["import", "export"]),
  importMapping: z.array(importPairSchema).max(50).optional(),
  exportColumns: z.array(exportColumnSchema).max(50).optional(),
});

export const csvPresetDeleteSchema = z.object({
  id: z.string().trim().min(1),
});

export interface CsvMappingPreset {
  id: string;
  name: string;
  direction: "import" | "export";
  importMapping?: CsvColumnMappingPair[];
  exportColumns?: CsvExportColumn[];
  updatedAt: number;
}

function parsePresetsJson(raw: string | undefined): CsvMappingPreset[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CsvMappingPreset[]) : [];
  } catch {
    return [];
  }
}

export function getCsvMappingPresets(
  db: WaxlyDb,
  direction?: "import" | "export",
  userId: string = ""
): CsvMappingPreset[] {
  const row = db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(and(eq(appSettings.userId, userId), eq(appSettings.key, CSV_PRESETS_SETTING_KEY)))
    .get();
  const all = parsePresetsJson(row?.value);
  return direction ? all.filter((p) => p.direction === direction) : all;
}

export function saveCsvMappingPreset(
  db: WaxlyDb,
  input: z.infer<typeof csvPresetInputSchema>,
  userId: string = ""
): { preset: CsvMappingPreset; presets: CsvMappingPreset[] } {
  const now = Date.now();
  const normalizedName = input.name.trim();

  return db.transaction((tx) => {
    const row = tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(and(eq(appSettings.userId, userId), eq(appSettings.key, CSV_PRESETS_SETTING_KEY)))
      .get();

    const existing = parsePresetsJson(row?.value);
    const matchIdx = existing.findIndex(
      (p) =>
        p.direction === input.direction &&
        p.name.toLowerCase() === normalizedName.toLowerCase()
    );

    const preset: CsvMappingPreset = {
      id: matchIdx >= 0 ? existing[matchIdx].id : crypto.randomUUID(),
      name: normalizedName,
      direction: input.direction,
      ...(input.direction === "import"
        ? { importMapping: (input.importMapping ?? []) as CsvColumnMappingPair[] }
        : { exportColumns: (input.exportColumns ?? []) as CsvExportColumn[] }),
      updatedAt: now,
    };

    const next = [...existing];
    if (matchIdx >= 0) next[matchIdx] = preset;
    else next.push(preset);

    tx.insert(appSettings)
      .values({
        userId,
        key: CSV_PRESETS_SETTING_KEY,
        value: JSON.stringify(next),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [appSettings.userId, appSettings.key],
        set: { value: JSON.stringify(next), updatedAt: now },
      })
      .run();

    return { preset, presets: next };
  });
}

export function deleteCsvMappingPreset(
  db: WaxlyDb,
  id: string,
  userId: string = ""
): CsvMappingPreset[] {
  const now = Date.now();
  return db.transaction((tx) => {
    const row = tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(and(eq(appSettings.userId, userId), eq(appSettings.key, CSV_PRESETS_SETTING_KEY)))
      .get();

    const next = parsePresetsJson(row?.value).filter((p) => p.id !== id);
    tx.insert(appSettings)
      .values({
        userId,
        key: CSV_PRESETS_SETTING_KEY,
        value: JSON.stringify(next),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [appSettings.userId, appSettings.key],
        set: { value: JSON.stringify(next), updatedAt: now },
      })
      .run();

    return next;
  });
}
