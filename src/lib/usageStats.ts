import { and, eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { appSettings } from "@/db/schema";

export const FEATURE_USAGE_SETTING_KEY = "feature_usage_counts";

export const TRACKED_FEATURES = [
  "card_add_manual",
  "card_scan_webcam",
  "csv_import",
  "price_sync",
  "sale_logged",
] as const;

export type TrackedFeature = (typeof TRACKED_FEATURES)[number];

export const TRACKED_FEATURE_LABELS: Record<TrackedFeature, string> = {
  card_add_manual: "Manual / Catalog Add",
  card_scan_webcam: "Webcam / AI Scanner",
  csv_import: "CSV Import",
  price_sync: "Automated Price Sync",
  sale_logged: "Sales Logged",
};

export type FeatureUsageCounts = Record<TrackedFeature, number>;

function emptyUsageCounts(): FeatureUsageCounts {
  return {
    card_add_manual: 0,
    card_scan_webcam: 0,
    csv_import: 0,
    price_sync: 0,
    sale_logged: 0,
  };
}

export function getFeatureUsageStats(db: WaxlyDb, userId: string = ""): FeatureUsageCounts {
  const row = db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(and(eq(appSettings.userId, userId), eq(appSettings.key, FEATURE_USAGE_SETTING_KEY)))
    .get();

  const counts = emptyUsageCounts();
  if (!row?.value) return counts;

  try {
    const parsed = JSON.parse(row.value) as Record<string, unknown>;
    for (const key of TRACKED_FEATURES) {
      const val = parsed[key];
      if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
        counts[key] = Math.floor(val);
      }
    }
  } catch {
    // Ignore malformed JSON
  }
  return counts;
}

export function incrementFeatureUsage(
  db: WaxlyDb,
  feature: TrackedFeature,
  userId: string = ""
): void {
  const now = Date.now();
  db.transaction((tx) => {
    const row = tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(and(eq(appSettings.userId, userId), eq(appSettings.key, FEATURE_USAGE_SETTING_KEY)))
      .get();

    const next = emptyUsageCounts();
    if (row?.value) {
      try {
        const parsed = JSON.parse(row.value) as Record<string, unknown>;
        for (const key of TRACKED_FEATURES) {
          const val = parsed[key];
          if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
            next[key] = Math.floor(val);
          }
        }
      } catch {
        // Ignore malformed JSON
      }
    }

    next[feature] = (next[feature] ?? 0) + 1;

    tx.insert(appSettings)
      .values({
        userId,
        key: FEATURE_USAGE_SETTING_KEY,
        value: JSON.stringify(next),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [appSettings.userId, appSettings.key],
        set: { value: JSON.stringify(next), updatedAt: now },
      })
      .run();
  });
}
