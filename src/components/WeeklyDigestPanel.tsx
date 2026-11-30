"use client";

import { X } from "lucide-react";
import type { WeeklyVaultDigest } from "@/lib/digest";
import { formatCents } from "@/lib/portfolio";

interface WeeklyDigestPanelProps {
  digest: WeeklyVaultDigest;
  onDismiss: () => void;
}

export function WeeklyDigestPanel({ digest, onDismiss }: WeeklyDigestPanelProps) {
  return (
    <section
      aria-label="Weekly vault digest"
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/5 px-5 py-3.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-semibold text-amber-700 dark:text-amber-300">This Week ({digest.weekKey})</span>
        <span className="tabular-nums text-foreground">
          7D Change:{" "}
          <strong
            className={digest.sevenDayDeltaCents >= 0 ? "text-emerald-400" : "text-rose-400"}
          >
            {digest.sevenDayDeltaCents >= 0 ? "+" : ""}
            {formatCents(digest.sevenDayDeltaCents)}
            {digest.sevenDayDeltaPercent !== null
              ? ` (${digest.sevenDayDeltaPercent >= 0 ? "+" : ""}${digest.sevenDayDeltaPercent}%)`
              : ""}
          </strong>
        </span>
        {digest.topGainer && (
          <span className="text-foreground/90">
            Top Gainer:{" "}
            <strong className="text-emerald-400">
              {digest.topGainer.name} (+{formatCents(digest.topGainer.deltaCents)})
            </strong>
          </span>
        )}
        {digest.topLoser && (
          <span className="text-foreground/90">
            Top Loser:{" "}
            <strong className="text-rose-400">
              {digest.topLoser.name} ({formatCents(digest.topLoser.deltaCents)})
            </strong>
          </span>
        )}
        <span className="text-muted-foreground">
          {digest.sellSignalsCount} sell signal(s) · {digest.staleSyncCount} stale card(s)
        </span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss weekly digest"
        className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </section>
  );
}
