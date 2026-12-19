"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MonthlyCashFlowSummary } from "@/lib/dashboardAnalytics";
import { formatCents } from "@/lib/portfolio";

interface CashFlowChartCardProps {
  cashFlow: MonthlyCashFlowSummary;
}

const SVG_W = 520;
const SVG_H = 160;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;
const PAD_LEFT = 8;
const PAD_RIGHT = 8;
const PLOT_H = SVG_H - PAD_TOP - PAD_BOTTOM;
const PLOT_W = SVG_W - PAD_LEFT - PAD_RIGHT;

/** Trailing 12-month Spent vs. Sold hobby cash-flow SVG bar chart. */
export function CashFlowChartCard({ cashFlow }: CashFlowChartCardProps) {
  const maxCents = Math.max(
    100,
    ...cashFlow.months.flatMap((m) => [m.spentCents, m.soldCents])
  );
  const slotW = PLOT_W / Math.max(1, cashFlow.months.length);
  const barW = Math.max(6, Math.min(16, (slotW - 8) / 2));
  const hasActivity = cashFlow.months.some((m) => m.spentCents > 0 || m.soldCents > 0);
  const netPositive = cashFlow.ytdNetCents >= 0;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-2">
        <div>
          <CardTitle className="text-base">Hobby Cash Flow</CardTitle>
          <CardDescription>Spent vs. Sold (last 12 months)</CardDescription>
        </div>
        <div className="text-end">
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Net YTD
          </p>
          <p
            className={`text-sm font-bold tabular-nums ${
              netPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-amber-700 dark:text-amber-300"
            }`}
          >
            {netPositive ? "+" : ""}
            {formatCents(cashFlow.ytdNetCents)}
          </p>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-3">
        {!hasActivity ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            No purchase or sale activity recorded in the last 12 months.
          </p>
        ) : (
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="h-40 w-full"
            role="img"
            aria-label="Monthly spent versus sold cash flow chart"
          >
            <line
              x1={PAD_LEFT}
              x2={SVG_W - PAD_RIGHT}
              y1={PAD_TOP + PLOT_H}
              y2={PAD_TOP + PLOT_H}
              stroke="var(--border)"
              strokeWidth="1"
            />
            {cashFlow.months.map((m, i) => {
              const center = PAD_LEFT + slotW * i + slotW / 2;
              const spentH = m.spentCents > 0 ? Math.max(2, (m.spentCents / maxCents) * PLOT_H) : 0;
              const soldH = m.soldCents > 0 ? Math.max(2, (m.soldCents / maxCents) * PLOT_H) : 0;
              return (
                <g key={m.key}>
                  <title>{`${m.label}: Spent ${formatCents(m.spentCents)} • Sold ${formatCents(m.soldCents)}`}</title>
                  {spentH > 0 && (
                    <rect
                      x={center - barW - 1}
                      y={PAD_TOP + PLOT_H - spentH}
                      width={barW}
                      height={spentH}
                      rx="2"
                      fill="var(--primary)"
                      opacity="0.85"
                    />
                  )}
                  {soldH > 0 && (
                    <rect
                      x={center + 1}
                      y={PAD_TOP + PLOT_H - soldH}
                      width={barW}
                      height={soldH}
                      rx="2"
                      fill="rgb(16 185 129)"
                      opacity="0.9"
                    />
                  )}
                  <text
                    x={center}
                    y={SVG_H - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--muted-foreground)"
                  >
                    {m.label}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground tabular-nums">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" />
              Spent: {formatCents(cashFlow.ytdSpentCents)} YTD
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Sold: {formatCents(cashFlow.ytdSoldCents)} YTD
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
