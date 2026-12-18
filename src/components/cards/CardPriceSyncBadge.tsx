"use client";

import type { CardRow } from "@/db/schema";
import { getPriceSyncDisplay } from "@/lib/syncStatus";

interface CardPriceSyncBadgeProps {
  lastPriceSyncAt: number | null;
  lastPriceSyncStatus: CardRow["lastPriceSyncStatus"];
}

export function CardPriceSyncBadge({
  lastPriceSyncAt,
  lastPriceSyncStatus,
}: CardPriceSyncBadgeProps) {
  const syncInfo = getPriceSyncDisplay(lastPriceSyncAt, lastPriceSyncStatus);
  const toneClasses =
    syncInfo.tone === "emerald"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : syncInfo.tone === "amber"
        ? "border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-200"
        : syncInfo.tone === "rose"
          ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          : "border-border bg-background text-muted-foreground";

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${toneClasses}`}
    >
      <span suppressHydrationWarning className="font-medium">{syncInfo.detailText}</span>
      <span className="rounded-md border border-current/25 px-2 py-0.5 text-[11px] font-semibold">
        {syncInfo.badgeText}
      </span>
    </div>
  );
}
