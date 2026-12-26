import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { getFeatureUsageStats, incrementFeatureUsage } from "../usageStats";

describe("Local feature usage stats", () => {
  it("increments and reads local feature usage counters in SQLite", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      expect(getFeatureUsageStats(db)).toEqual({
        card_add_manual: 0,
        card_scan_webcam: 0,
        csv_import: 0,
        price_sync: 0,
        sale_logged: 0,
        inline_qty_edit: 0,
        inline_cost_edit: 0,
      });

      incrementFeatureUsage(db, "card_add_manual");
      incrementFeatureUsage(db, "card_add_manual");
      incrementFeatureUsage(db, "sale_logged");
      incrementFeatureUsage(db, "inline_qty_edit");
      incrementFeatureUsage(db, "inline_cost_edit");

      const stats = getFeatureUsageStats(db);
      expect(stats.card_add_manual).toBe(2);
      expect(stats.sale_logged).toBe(1);
      expect(stats.inline_qty_edit).toBe(1);
      expect(stats.inline_cost_edit).toBe(1);
      expect(stats.card_scan_webcam).toBe(0);
    } finally {
      sqlite.close();
    }
  });
});
