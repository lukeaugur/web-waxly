"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PriceTierBucket } from "@/lib/dashboardAnalytics";
import { formatCents } from "@/lib/portfolio";

interface PriceTierChartCardProps {
  tiers: PriceTierBucket[];
}

/** Horizontal bar distribution showing bulk vs. grail concentration by per-card price. */
export function PriceTierChartCard({ tiers }: PriceTierChartCardProps) {
  const maxValueCents = Math.max(1, ...tiers.map((t) => t.totalValueCents));
  const hasValues = tiers.some((t) => t.totalValueCents > 0);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Value by Price Tier</CardTitle>
        <CardDescription>Individual card price distribution across your vault</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-center gap-3">
        {!hasValues ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            Add cards with market valuations to see price-tier concentration.
          </p>
        ) : (
          tiers.map((tier) => {
            const widthPct =
              tier.totalValueCents > 0
                ? Math.max(2, Math.round((tier.totalValueCents / maxValueCents) * 100))
                : 0;
            return (
              <div key={tier.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{tier.label}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {tier.cardCount.toLocaleString()} cards
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {formatCents(tier.totalValueCents)}
                    </span>
                    <span className="w-8 text-end text-[11px] text-muted-foreground">
                      {tier.sharePercent}%
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  {widthPct > 0 && (
                    <div
                      className="h-full rounded-full bg-amber-500/85 transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
