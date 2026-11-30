"use client";

import { TrendingUp } from "lucide-react";
import { formatCents } from "@/lib/portfolio";
import type { SellSignal } from "@/lib/sellSignals";

interface SellSignalsPanelProps {
  signals: SellSignal[];
  onSelectCard: (cardId: string) => void;
}

export function SellSignalsPanel({ signals, onSelectCard }: SellSignalsPanelProps) {
  if (signals.length === 0) return null;

  return (
    <section
      aria-label="Sell signals"
      className="mb-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-emerald-700 dark:text-emerald-300">
          <TrendingUp className="h-4 w-4" />
          Sell Signals (&ldquo;Take Profit&rdquo;)
        </h2>
        <span className="text-xs text-muted-foreground">
          Cards up ≥25% (7D) or ≥2.0× cost basis
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {signals.map((sig) => (
          <div
            key={sig.cardId}
            className="flex items-center justify-between rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm"
          >
            <div>
              <button
                type="button"
                onClick={() => onSelectCard(sig.cardId)}
                className="text-left font-medium text-foreground hover:text-amber-700 dark:text-amber-300 hover:underline"
              >
                {sig.name}
              </button>
              <p className="text-xs text-emerald-400">{sig.reasons.join(" · ")}</p>
            </div>
            <div className="text-right tabular-nums">
              <p className="font-semibold text-foreground">{formatCents(sig.marketValueCents)}</p>
              <p className="text-[11px] text-emerald-400">
                +{formatCents(sig.totalGainCents)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
