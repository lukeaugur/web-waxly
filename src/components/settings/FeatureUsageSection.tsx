"use client";

import {
  TRACKED_FEATURE_LABELS,
  TRACKED_FEATURES,
  type FeatureUsageCounts,
} from "@/lib/usageStats";

interface FeatureUsageSectionProps {
  usageStats: FeatureUsageCounts;
}

/** Private local feature usage counters displayed on /settings. */
export function FeatureUsageSection({ usageStats }: FeatureUsageSectionProps) {
  return (
    <section
      aria-label="Local Feature Usage"
      className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-6"
    >
      <h3 className="text-base font-semibold text-white">Local Feature Usage</h3>
      <p className="mt-0.5 text-xs text-zinc-400">
        Private local counters showing which capture and workflow tools you use most.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-5">
        {TRACKED_FEATURES.map((key) => (
          <div
            key={key}
            className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3"
          >
            <p className="text-[11px] text-zinc-400">{TRACKED_FEATURE_LABELS[key]}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-amber-300">
              {usageStats[key]}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
