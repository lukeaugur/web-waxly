"use client";

import {
  TRACKED_FEATURE_LABELS,
  TRACKED_FEATURES,
  type FeatureUsageCounts,
} from "@/lib/usageConstants";

interface FeatureUsageSectionProps {
  usageStats: FeatureUsageCounts;
}

/** Private local feature usage counters displayed on /settings. */
export function FeatureUsageSection({ usageStats }: FeatureUsageSectionProps) {
  return (
    <section
      aria-label="Local Feature Usage"
      className="rounded-2xl border border-border bg-card p-6"
    >
      <h3 className="text-base font-semibold text-foreground">Local Feature Usage</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Private local counters showing which capture and workflow tools you use most.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-5">
        {TRACKED_FEATURES.map((key) => (
          <div
            key={key}
            className="rounded-xl border border-border bg-background p-3"
          >
            <p className="text-[11px] text-muted-foreground">{TRACKED_FEATURE_LABELS[key]}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">
              {usageStats[key]}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
