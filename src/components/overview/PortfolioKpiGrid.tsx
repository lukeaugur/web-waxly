"use client";

import { Layers, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatCents, type PortfolioSummary, type SalesSummary } from "@/lib/portfolio";

interface PortfolioKpiGridProps {
  displayMarketValueCents: number;
  displayGainLossCents: number;
  displayRoiPercent: number | null;
  summary: PortfolioSummary;
  salesSummary: SalesSummary | null;
  collectionsCount: number;
}

export function PortfolioKpiGrid({
  displayMarketValueCents,
  displayGainLossCents,
  displayRoiPercent,
  summary,
  salesSummary,
  collectionsCount,
}: PortfolioKpiGridProps) {
  const gainPositive = displayGainLossCents >= 0;

  return (
    <section
      aria-label="Portfolio summary"
      className="grid gap-4 @md/main:grid-cols-2 @4xl/main:grid-cols-4"
    >
      <Card className="py-5">
        <CardContent className="px-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Market Value
          </p>
          <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
            {formatCents(displayMarketValueCents)}
          </p>
        </CardContent>
      </Card>

      <Card className="py-5">
        <CardContent className="px-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Cost Basis
          </p>
          <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
            {formatCents(summary.totalCostBasisCents)}
          </p>
        </CardContent>
      </Card>

      <Card className="py-5">
        <CardContent className="px-5">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Unrealized Gain / Loss
            {gainPositive ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
            )}
          </p>
          <p
            className={`mt-2 flex flex-wrap items-baseline gap-x-1.5 text-[length:var(--text-kpi)] font-bold tabular-nums ${
              gainPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            <span>
              {gainPositive ? "+" : ""}
              {formatCents(displayGainLossCents)}
            </span>
            {displayRoiPercent !== null ? (
              <span className="text-sm font-medium opacity-80">
                ({Number(displayRoiPercent.toFixed(2))}%)
              </span>
            ) : (
              ""
            )}
          </p>
          {salesSummary && salesSummary.totalSalesCount > 0 && (
            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
              Realized:{" "}
              <span
                className={
                  salesSummary.realizedGainLossCents >= 0
                    ? "font-medium text-emerald-600 dark:text-emerald-400"
                    : "font-medium text-rose-600 dark:text-rose-400"
                }
              >
                {salesSummary.realizedGainLossCents >= 0 ? "+" : ""}
                {formatCents(salesSummary.realizedGainLossCents)}
              </span>{" "}
              ({salesSummary.totalQuantitySold.toLocaleString()} sold)
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="py-5">
        <CardContent className="px-5">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Layers className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Total Cards
          </p>
          <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
            {summary.totalQuantity.toLocaleString()}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              ({summary.uniqueCards.toLocaleString()} unique • {collectionsCount.toLocaleString()} binders)
            </span>
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
