export type PriceSyncStatus = "updated" | "preserved" | "no_data" | "error" | null | undefined;

export interface PriceSyncDisplay {
  shortLabel: string;
  badgeText: string;
  detailText: string;
  tone: "emerald" | "amber" | "rose" | "muted";
}

export function formatRelativeSyncTime(timestampMs: number, nowMs = Date.now()): string {
  const diffMs = Math.max(0, nowMs - timestampMs);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function getPriceSyncDisplay(
  lastPriceSyncAt: number | null | undefined,
  lastPriceSyncStatus: PriceSyncStatus,
  nowMs = Date.now()
): PriceSyncDisplay {
  if (!lastPriceSyncAt) {
    return {
      shortLabel: "Not synced",
      badgeText: "Not synced",
      detailText: "Market value has not been synced via an API yet.",
      tone: "muted",
    };
  }

  const relative = formatRelativeSyncTime(lastPriceSyncAt, nowMs);
  const exact = new Date(lastPriceSyncAt).toLocaleString();

  if (lastPriceSyncStatus === "preserved") {
    return {
      shortLabel: `Kept baseline • ${relative}`,
      badgeText: "Baseline preserved",
      detailText: `Last checked ${exact} — low-confidence comp skipped to protect existing baseline.`,
      tone: "amber",
    };
  }

  if (lastPriceSyncStatus === "no_data") {
    return {
      shortLabel: `No new sales • ${relative}`,
      badgeText: "No new sales/data",
      detailText: `Last checked ${exact} — no new sales or pricing data found.`,
      tone: "amber",
    };
  }

  if (lastPriceSyncStatus === "error") {
    return {
      shortLabel: `Sync error • ${relative}`,
      badgeText: "Sync error",
      detailText: `Last sync attempt failed on ${exact}.`,
      tone: "rose",
    };
  }

  return {
    shortLabel: `Synced • ${relative}`,
    badgeText: "Synced",
    detailText: `Market value last synced on ${exact}.`,
    tone: "emerald",
  };
}
