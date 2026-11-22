"use client";

import type { VaultHygieneReport } from "@/lib/hygiene";

interface VaultHygienePanelProps {
  report: VaultHygieneReport;
  onSelectCard: (cardId: string) => void;
}

export function VaultHygienePanel({ report, onSelectCard }: VaultHygienePanelProps) {
  if (
    report.zeroCostCount === 0 &&
    report.zeroMarketCount === 0 &&
    report.staleSyncCount === 0
  ) {
    return null;
  }

  return (
    <section
      aria-label="Vault hygiene"
      className="mb-8 rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-white">Vault Hygiene</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {report.zeroCostCount > 0 && (
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-amber-300">
              {report.zeroCostCount} missing cost basis
            </span>
          )}
          {report.zeroMarketCount > 0 && (
            <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-rose-300">
              {report.zeroMarketCount} $0 market value
            </span>
          )}
          {report.staleSyncCount > 0 && (
            <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-zinc-300">
              {report.staleSyncCount} stale (&gt;30D)
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {report.items.map((item) => (
          <button
            key={item.cardId}
            type="button"
            onClick={() => onSelectCard(item.cardId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-xs text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300"
          >
            <span className="font-medium">{item.name}</span>
            <span className="text-[10px] text-zinc-500">
              ({item.issues
                .map((i) =>
                  i === "zero_cost"
                    ? "$0 cost"
                    : i === "zero_market"
                      ? "$0 value"
                      : "stale"
                )
                .join(", ")})
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
