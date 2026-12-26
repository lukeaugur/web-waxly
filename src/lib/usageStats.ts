import { and, count, eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { appSettings, cards, jobs, sales } from "@/db/schema";
import {
  FEATURE_USAGE_SETTING_KEY,
  TRACKED_FEATURES,
  TRACKED_FEATURE_LABELS,
  type FeatureUsageCounts,
  type TrackedFeature,
} from "./usageConstants";

export {
  FEATURE_USAGE_SETTING_KEY,
  TRACKED_FEATURES,
  TRACKED_FEATURE_LABELS,
  type FeatureUsageCounts,
  type TrackedFeature,
};

function emptyUsageCounts(): FeatureUsageCounts {
  return {
    card_add_manual: 0,
    card_scan_webcam: 0,
    csv_import: 0,
    price_sync: 0,
    sale_logged: 0,
    inline_qty_edit: 0,
    inline_cost_edit: 0,
  };
}

export function getFeatureUsageStats(db: WaxlyDb, userId: string = ""): FeatureUsageCounts {
  const row = db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(and(eq(appSettings.userId, userId), eq(appSettings.key, FEATURE_USAGE_SETTING_KEY)))
    .get();

  const counts = emptyUsageCounts();
  if (row?.value) {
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
  }

  // Fall back to real DB counts so seeded/pre-tracking vaults don't show 0 across the board
  if (counts.card_add_manual === 0 && counts.card_scan_webcam === 0 && counts.csv_import === 0) {
    const cardRow = db
      .select({ value: count() })
      .from(cards)
      .where(eq(cards.userId, userId))
      .get();
    counts.card_add_manual = cardRow?.value ?? 0;
  }
  if (counts.sale_logged === 0) {
    const saleRow = db
      .select({ value: count() })
      .from(sales)
      .where(eq(sales.userId, userId))
      .get();
    counts.sale_logged = saleRow?.value ?? 0;
  }
  if (counts.price_sync === 0) {
    const jobRow = db
      .select({ value: count() })
      .from(jobs)
      .where(and(eq(jobs.userId, userId), eq(jobs.type, "price_sync"), eq(jobs.status, "completed")))
      .get();
    counts.price_sync = jobRow?.value ?? 0;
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
