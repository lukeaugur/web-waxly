"use client";

import { Layers, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatCents, type PortfolioSummary, type SalesSummary } from "@/lib/portfolio";

interface PortfolioKpiGridProps {
  valuationMode: "gross" | "net";
  displayMarketValueCents: number;
  displayGainLossCents: number;
  displayRoiPercent: number | null;
  summary: PortfolioSummary;
  salesSummary: SalesSummary | null;
  collectionsCount: number;
}

export function PortfolioKpiGrid({
  valuationMode,
  displayMarketValueCents,
  displayGainLossCents,
  displayRoiPercent,
  summary,
  salesSummary,
  collectionsCount,
}: PortfolioKpiGridProps) {
  const gainPositive = displayGainLossCents >= 0;

  return (
    <section aria-label="Portfolio summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card className="py-5">
        <CardContent className="px-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {valuationMode === "net" ? "Net Walk-Away Value" : "Market Value"}
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {formatCents(displayMarketValueCents)}
          </p>
        </CardContent>
      </Card>

      <Card className="py-5">
        <CardContent className="px-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Cost Basis
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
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
            className={`mt-2 text-2xl font-bold tabular-nums ${
              gainPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {gainPositive ? "+" : ""}
            {formatCents(displayGainLossCents)}
            {displayRoiPercent !== null ? (
              <span className="ml-1.5 text-sm font-medium opacity-80">
                ({displayRoiPercent}%)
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
              ({salesSummary.totalQuantitySold} sold)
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
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {summary.totalQuantity}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              ({summary.uniqueCards} unique • {collectionsCount} binders)
            </span>
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
