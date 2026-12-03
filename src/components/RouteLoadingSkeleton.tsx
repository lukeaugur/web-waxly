"use client";

import { AppShell } from "./AppShell";

export function RouteLoadingSkeleton({ label = "Loading vault..." }: { label?: string }) {
  const cleanTitle = label.replace(/^Loading\s+/i, "").replace(/\.+$/, "") || "Waxly";

  return (
    <AppShell title={cleanTitle}>
      <div
        role="status"
        aria-label={label}
        className="flex min-h-[60vh] w-full flex-col gap-6"
      >
        <div className="flex items-center justify-between">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
          <div className="h-9 w-28 animate-pulse rounded-lg bg-muted" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-border bg-card/60" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl border border-border bg-card/60" />
      </div>
    </AppShell>
  );
}
