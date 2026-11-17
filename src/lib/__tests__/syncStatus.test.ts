import { describe, expect, it } from "vitest";
import { formatRelativeSyncTime, getPriceSyncDisplay } from "../syncStatus";

describe("syncStatus helper", () => {
  it("formats relative sync timestamps", () => {
    const now = 1_700_000_000_000;
    expect(formatRelativeSyncTime(now - 20_000, now)).toBe("just now");
    expect(formatRelativeSyncTime(now - 5 * 60_000, now)).toBe("5m ago");
    expect(formatRelativeSyncTime(now - 3 * 3_600_000, now)).toBe("3h ago");
    expect(formatRelativeSyncTime(now - 2 * 86_400_000, now)).toBe("2d ago");
  });

  it("returns clear labels and tones for each sync status", () => {
    const now = 1_700_000_000_000;

    expect(getPriceSyncDisplay(null, null, now)).toMatchObject({
      shortLabel: "Not synced",
      tone: "muted",
    });

    expect(getPriceSyncDisplay(now - 3_600_000, "updated", now)).toMatchObject({
      shortLabel: "Synced • 1h ago",
      badgeText: "Synced",
      tone: "emerald",
    });

    const noData = getPriceSyncDisplay(now - 120_000, "no_data", now);
    expect(noData.shortLabel).toBe("No new sales • 2m ago");
    expect(noData.tone).toBe("amber");
    expect(noData.detailText).toContain("no new sales or pricing data found");

    expect(getPriceSyncDisplay(now - 60_000, "error", now)).toMatchObject({
      shortLabel: "Sync error • 1m ago",
      tone: "rose",
    });
  });
});
