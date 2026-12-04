"use client";

import Link from "next/link";
import { formatCents } from "@/lib/portfolio";
import type { TheCardApiLookupResult } from "@/lib/thecardapi";

interface TheCardApiLookupPanelProps {
  priceLookupError: { message: string; missingKey?: boolean } | null;
  priceResult: TheCardApiLookupResult | null;
  onCloseModal: () => void;
  onApplyMedian: (formattedDollars: string) => void;
}

/** Displays live sold-comps median, IQR confidence, liquidity, and platform arbitrage hints. */
export function TheCardApiLookupPanel({
  priceLookupError,
  priceResult,
  onCloseModal,
  onApplyMedian,
}: TheCardApiLookupPanelProps) {
  return (
    <>
      {priceLookupError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          <span>{priceLookupError.message}</span>
          {priceLookupError.missingKey && (
            <Link
              href="/settings"
              onClick={onCloseModal}
              className="font-semibold text-amber-700 underline hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
            >
              Open Configuration →
            </Link>
          )}
        </div>
      )}

      {priceResult && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                The Card API ({priceResult.summary.sampleCount} sales):
              </span>{" "}
              {priceResult.summary.sampleCount > 0 ? (
                <span className="text-foreground">
                  Median{" "}
                  <strong className="text-foreground">
                    {formatCents(priceResult.summary.medianCents)}
                  </strong>{" "}
                  • Range {formatCents(priceResult.summary.lowCents)}–
                  {formatCents(priceResult.summary.highCents)}
                </span>
              ) : (
                <span className="text-muted-foreground">
                  No recent sales found for &ldquo;{priceResult.query}&rdquo;.
                </span>
              )}
            </div>
            {priceResult.summary.medianCents > 0 && (
              <button
                type="button"
                onClick={() =>
                  onApplyMedian((priceResult.summary.medianCents / 100).toFixed(2))
                }
                className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-500/30"
              >
                Apply Median ({formatCents(priceResult.summary.medianCents)})
              </button>
            )}
          </div>
          {priceResult.summary.sampleCount > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {priceResult.summary.confidence && (
                <span className="rounded bg-card px-1.5 py-0.5 capitalize text-foreground/90">
                  Confidence: {priceResult.summary.confidence}
                </span>
              )}
              {(priceResult.summary.outliersRemoved ?? 0) > 0 && (
                <span className="rounded bg-amber-400/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                  {priceResult.summary.outliersRemoved} outlier(s) filtered
                </span>
              )}
              {priceResult.liquidity && (
                <span className="rounded bg-card px-1.5 py-0.5 text-foreground/90">
                  Liquidity: {priceResult.liquidity.label}
                </span>
              )}
              {priceResult.arbitrage &&
                priceResult.arbitrage.recommendedPlatform !== "even" && (
                  <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                    Best net: {priceResult.arbitrage.recommendedPlatform.toUpperCase()} (+
                    {priceResult.arbitrage.advantagePercent}%)
                  </span>
                )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
