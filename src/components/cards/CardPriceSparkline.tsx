"use client";

import { useId, useMemo } from "react";
import type { PriceSnapshotRow } from "@/db/schema";
import { calculateCardMomentum } from "@/lib/hygiene";
import { formatCents } from "@/lib/portfolio";
import { calculateCardAth } from "@/lib/tickerAndAth";

const SPARK_W = 360;
const SPARK_H = 88;
const SPARK_PAD = 8;

function formatSnapshotDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

interface CardPriceSparklineProps {
  marketValueCents: number;
  snapshots: PriceSnapshotRow[];
  loadingSnapshots: boolean;
}

/** Per-card SVG price history sparkline with ATH, momentum, and recent snapshot list. */
export function CardPriceSparkline({
  marketValueCents,
  snapshots,
  loadingSnapshots,
}: CardPriceSparklineProps) {
  const gradId = useId();
  const momentum = useMemo(() => calculateCardMomentum(snapshots), [snapshots]);
  const ath = useMemo(
    () => calculateCardAth(marketValueCents, snapshots),
    [marketValueCents, snapshots]
  );

  const sparkline = useMemo(() => {
    if (snapshots.length < 2) return null;
    const values = snapshots.map((s) => s.marketValueCents);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    const pad = span > 0 ? span * 0.15 : Math.max(100, max * 0.1);
    const yMin = Math.max(0, min - pad);
    const yMax = max + pad;
    const effSpan = Math.max(1, yMax - yMin);

    const coords = snapshots.map((s, idx) => {
      const x =
        SPARK_PAD + (idx / (snapshots.length - 1)) * (SPARK_W - SPARK_PAD * 2);
      const y =
        SPARK_PAD + (1 - (s.marketValueCents - yMin) / effSpan) * (SPARK_H - SPARK_PAD * 2);
      return { x, y, snap: s };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
      SPARK_H - SPARK_PAD
    ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(SPARK_H - SPARK_PAD).toFixed(1)} Z`;

    return { coords, linePath, areaPath, min, max };
  }, [snapshots]);

  return (
    <div className="mb-5 rounded-2xl border border-border bg-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Price History</h3>
          {momentum && (
            <span
              title="7-day average vs. 30-day baseline"
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums ${
                momentum.direction === "rising"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : momentum.direction === "cooling"
                    ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {momentum.direction === "rising"
                ? `↗ ${momentum.label} (+${momentum.deltaPercent}%)`
                : momentum.direction === "cooling"
                  ? `↘ ${momentum.label} (${momentum.deltaPercent}%)`
                  : `→ ${momentum.label} (${momentum.deltaPercent >= 0 ? "+" : ""}${momentum.deltaPercent}%)`}
            </span>
          )}
        </div>
        <span className="text-xs text-muted-foreground">{snapshots.length} snapshots</span>
      </div>

      {loadingSnapshots ? (
        <p className="py-6 text-center text-xs text-muted-foreground">Loading snapshots...</p>
      ) : snapshots.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          No snapshots recorded yet.
        </p>
      ) : snapshots.length === 1 || !sparkline ? (
        <p className="py-4 text-center text-xs text-muted-foreground tabular-nums">
          1 snapshot on {formatSnapshotDate(snapshots[0].recordedAt)}:{" "}
          <span className="font-semibold text-amber-700 dark:text-amber-300">
            {formatCents(snapshots[0].marketValueCents)}
          </span>{" "}
          ({snapshots[0].source})
        </p>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
            className="h-22 w-full overflow-visible"
            role="img"
            aria-label="Per-card price history sparkline"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={sparkline.areaPath} fill={`url(#${gradId})`} />
            <path
              d={sparkline.linePath}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {sparkline.coords.map((c) => (
              <circle
                key={c.snap.id}
                cx={c.x}
                cy={c.y}
                r="2.5"
                fill="var(--primary)"
                stroke="var(--card)"
                strokeWidth="1"
              />
            ))}
          </svg>
          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>Low: {formatCents(sparkline.min)}</span>
            {ath && (
              <span className={ath.atAth ? "font-semibold text-emerald-400" : "text-muted-foreground"}>
                {ath.atAth
                  ? "At All-Time High!"
                  : `ATH: ${formatCents(ath.athCents)} (${ath.offPeakPercent}%)`}
              </span>
            )}
            <span>High: {formatCents(sparkline.max)}</span>
          </div>
          <ul className="mt-3 max-h-28 divide-y divide-border overflow-y-auto text-xs">
            {[...snapshots]
              .reverse()
              .slice(0, 5)
              .map((s) => (
                <li key={s.id} className="flex items-center justify-between py-1.5">
                  <span className="text-muted-foreground">
                    {formatSnapshotDate(s.recordedAt)} ·{" "}
                    <span className="uppercase text-muted-foreground">{s.source}</span>
                  </span>
                  <span className="font-medium tabular-nums text-foreground">
                    {formatCents(s.marketValueCents)}
                  </span>
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  );
}
