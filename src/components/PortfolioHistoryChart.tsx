"use client";

import { useId, useMemo, useState } from "react";
import { LineChart, TrendingDown, TrendingUp } from "lucide-react";
import { calculatePercentChange, formatCents } from "@/lib/portfolio";
import {
  filterPortfolioHistoryByRange,
  type HistoryRange,
  type PortfolioHistoryPoint,
} from "@/lib/portfolioHistory";

interface PortfolioHistoryChartProps {
  history: PortfolioHistoryPoint[];
}

const RANGES: { id: HistoryRange; label: string }[] = [
  { id: "7d", label: "7D" },
  { id: "30d", label: "30D" },
  { id: "90d", label: "90D" },
  { id: "all", label: "All" },
];

const SVG_WIDTH = 720;
const SVG_HEIGHT = 220;
const PAD = { top: 16, right: 16, bottom: 28, left: 64 };
const PLOT_W = SVG_WIDTH - PAD.left - PAD.right;
const PLOT_H = SVG_HEIGHT - PAD.top - PAD.bottom;

function formatShortDate(isoDate: string): string {
  const ts = Date.parse(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(ts)) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(ts));
}

function formatAxisDollars(cents: number): string {
  const dollars = cents / 100;
  if (Math.abs(dollars) >= 1000) {
    return `$${(dollars / 1000).toFixed(dollars % 1000 === 0 ? 0 : 1)}k`;
  }
  return formatCents(cents);
}

export function PortfolioHistoryChart({ history }: PortfolioHistoryChartProps) {
  const gradientId = useId();
  const [range, setRange] = useState<HistoryRange>("30d");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const visiblePoints = useMemo(
    () => filterPortfolioHistoryByRange(history, range),
    [history, range]
  );

  const periodDelta = useMemo(() => {
    if (visiblePoints.length < 2) return null;
    const first = visiblePoints[0].marketValueCents;
    const last = visiblePoints[visiblePoints.length - 1].marketValueCents;
    const diff = last - first;
    const pct = calculatePercentChange(diff, first, 2);
    return { diff, pct };
  }, [visiblePoints]);

  const chartGeometry = useMemo(() => {
    if (visiblePoints.length < 2) return null;

    const allValues = visiblePoints.flatMap((p) =>
      p.costBasisCents > 0 ? [p.marketValueCents, p.costBasisCents] : [p.marketValueCents]
    );
    const rawMin = Math.min(...allValues);
    const rawMax = Math.max(...allValues);
    const span = rawMax - rawMin;
    const pad = span > 0 ? Math.round(span * 0.12) : Math.max(100, Math.round(rawMax * 0.1));
    const minVal = Math.max(0, rawMin - pad);
    const maxVal = rawMax + pad;
    const effectiveSpan = Math.max(1, maxVal - minVal);

    const coords = visiblePoints.map((pt, i) => {
      const x = PAD.left + (i / (visiblePoints.length - 1)) * PLOT_W;
      const y = PAD.top + (1 - (pt.marketValueCents - minVal) / effectiveSpan) * PLOT_H;
      const costY =
        PAD.top + (1 - (pt.costBasisCents - minVal) / effectiveSpan) * PLOT_H;
      return { x, y, costY, point: pt };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");

    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
      PAD.top + PLOT_H
    ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(PAD.top + PLOT_H).toFixed(1)} Z`;

    const hasCostBasis = visiblePoints.some((p) => p.costBasisCents > 0);
    let costPathStarted = false;
    const costPath = hasCostBasis
      ? coords
          .filter((c) => {
            if (c.point.costBasisCents <= 0) {
              costPathStarted = false;
              return false;
            }
            return true;
          })
          .map((c) => {
            const cmd = costPathStarted ? "L" : "M";
            costPathStarted = true;
            return `${cmd} ${c.x.toFixed(1)} ${c.costY.toFixed(1)}`;
          })
          .join(" ")
      : null;

    const yTicks = [0, 0.5, 1].map((ratio) => {
      const val = Math.round(minVal + (1 - ratio) * effectiveSpan);
      const y = PAD.top + ratio * PLOT_H;
      return { val, y };
    });

    const xTickIndices =
      visiblePoints.length <= 2
        ? visiblePoints.map((_, i) => i)
        : [0, Math.floor((visiblePoints.length - 1) / 2), visiblePoints.length - 1];

    return { coords, linePath, areaPath, costPath, yTicks, xTickIndices };
  }, [visiblePoints]);

  const activePoint =
    hoveredIdx !== null && visiblePoints[hoveredIdx]
      ? visiblePoints[hoveredIdx]
      : visiblePoints[visiblePoints.length - 1] ?? null;

  return (
    <section
      aria-label="Portfolio value history"
      className="flex h-full flex-col rounded-xl border border-border bg-card p-5 backdrop-blur"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <LineChart className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-semibold text-foreground">Portfolio Value History</h2>
            {periodDelta && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                  periodDelta.diff >= 0
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-rose-500/10 text-rose-400"
                }`}
              >
                {periodDelta.diff >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {periodDelta.diff >= 0 ? "+" : ""}
                {formatCents(periodDelta.diff)}
                {periodDelta.pct !== null
                  ? ` (${periodDelta.diff >= 0 ? "+" : ""}${periodDelta.pct}%)`
                  : ""}
              </span>
            )}
          </div>
          {activePoint && (
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              <span className="font-medium text-foreground">
                {formatShortDate(activePoint.date)}
              </span>
              {" · "}Market:{" "}
              <span className="font-semibold text-amber-700 dark:text-amber-300">
                {formatCents(activePoint.marketValueCents)}
              </span>
              {activePoint.costBasisCents > 0 && (
                <>
                  {" · "}Cost Basis:{" "}
                  <span className="text-foreground/90">
                    {formatCents(activePoint.costBasisCents)}
                  </span>
                </>
              )}
            </p>
          )}
        </div>

        <div
          role="group"
          aria-label="Chart timeframe"
          className="inline-flex rounded-xl border border-border bg-background p-1"
        >
          {RANGES.map((r) => {
            const active = range === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setRange(r.id);
                  setHoveredIdx(null);
                }}
                aria-pressed={active}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      {visiblePoints.length === 0 ? (
        <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-border bg-background px-4 text-center text-sm text-muted-foreground">
          No valuation history yet. Add or sync cards to start tracking portfolio value.
        </div>
      ) : visiblePoints.length === 1 || !chartGeometry ? (
        <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background px-4 text-center">
          <p className="text-sm font-medium text-foreground tabular-nums">
            {formatShortDate(visiblePoints[0].date)} —{" "}
            <span className="text-amber-700 dark:text-amber-300">
              {formatCents(visiblePoints[0].marketValueCents)}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            1 snapshot recorded. Daily price syncs and value updates will build your trend line over time.
          </p>
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="h-52 w-full overflow-visible select-none"
            role="img"
            aria-label="Portfolio market value over time"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines + Y labels */}
            {chartGeometry.yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={PAD.left}
                  y1={tick.y}
                  x2={SVG_WIDTH - PAD.right}
                  y2={tick.y}
                  stroke="var(--border)"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-muted-foreground text-[11px] tabular-nums"
                >
                  {formatAxisDollars(tick.val)}
                </text>
              </g>
            ))}

            {/* Cost basis reference line */}
            {chartGeometry.costPath && (
              <path
                d={chartGeometry.costPath}
                fill="none"
                stroke="var(--muted-foreground)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}

            {/* Area & Market value line */}
            <path d={chartGeometry.areaPath} fill={`url(#${gradientId})`} />
            <path
              d={chartGeometry.linePath}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* X-axis labels */}
            {chartGeometry.xTickIndices.map((idx) => {
              const coord = chartGeometry.coords[idx];
              if (!coord) return null;
              const anchor =
                idx === 0
                  ? "start"
                  : idx === chartGeometry.coords.length - 1
                    ? "end"
                    : "middle";
              return (
                <text
                  key={idx}
                  x={coord.x}
                  y={SVG_HEIGHT - 6}
                  textAnchor={anchor}
                  className="fill-muted-foreground text-[11px]"
                >
                  {formatShortDate(coord.point.date)}
                </text>
              );
            })}

            {/* Active crosshair & dot */}
            {hoveredIdx !== null && chartGeometry.coords[hoveredIdx] && (
              <g>
                <line
                  x1={chartGeometry.coords[hoveredIdx].x}
                  y1={PAD.top}
                  x2={chartGeometry.coords[hoveredIdx].x}
                  y2={PAD.top + PLOT_H}
                  stroke="var(--primary)"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
                <circle
                  cx={chartGeometry.coords[hoveredIdx].x}
                  cy={chartGeometry.coords[hoveredIdx].y}
                  r="4.5"
                  fill="var(--primary)"
                  stroke="var(--card)"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* Invisible hover/focus targets for each point */}
            {chartGeometry.coords.map((c, idx) => {
              const sliceW = Math.max(12, PLOT_W / chartGeometry.coords.length);
              return (
                <rect
                  key={c.point.date}
                  x={c.x - sliceW / 2}
                  y={PAD.top}
                  width={sliceW}
                  height={PLOT_H}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                />
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}
