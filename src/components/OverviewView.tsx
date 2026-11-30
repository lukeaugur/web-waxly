"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CardRow, CollectionRow } from "@/db/schema";
import { calculateBinderRoi, type TopMoversResult } from "@/lib/analytics";
import type { WeeklyVaultDigest } from "@/lib/digest";
import type { VaultHygieneReport } from "@/lib/hygiene";
import {
  calculateNetProceedsCents,
  DEFAULT_LIQUIDATION_CONFIG,
  type LiquidationFeeConfig,
} from "@/lib/intelligence";
import {
  calculatePortfolioSummary,
  formatCents,
  type PortfolioSummary,
  type SalesSummary,
} from "@/lib/portfolio";
import type { PortfolioHistoryPoint } from "@/lib/portfolioHistory";
import type { ScannedCardDraft } from "@/lib/scanner";
import type { SellSignal } from "@/lib/sellSignals";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/validation";
const AddEditCardModal = dynamic(
  () => import("./AddEditCardModal").then((m) => m.AddEditCardModal),
  { ssr: false }
);
import { AppShell } from "./AppShell";
const CardDetailDrawer = dynamic(
  () => import("./CardDetailDrawer").then((m) => m.CardDetailDrawer),
  { ssr: false }
);
import { PortfolioHistoryChart } from "./PortfolioHistoryChart";
import { PortfolioInsightsTabs } from "./overview/PortfolioInsightsTabs";
import { PortfolioKpiGrid } from "./overview/PortfolioKpiGrid";
import { WeeklyDigestPanel } from "./WeeklyDigestPanel";

interface OverviewViewProps {
  initialCards: CardRow[];
  initialSummary?: PortfolioSummary;
  collections: CollectionRow[];
  initialHistory?: PortfolioHistoryPoint[];
  initialSalesSummary?: SalesSummary | null;
  initialTopMovers?: TopMoversResult | null;
  initialSellSignals?: SellSignal[];
  initialHygiene?: VaultHygieneReport | null;
  initialWeeklyDigest?: WeeklyVaultDigest | null;
  feeConfig?: LiquidationFeeConfig;
}

export function OverviewView({
  initialCards,
  initialSummary,
  collections,
  initialHistory = [],
  initialSalesSummary = null,
  initialTopMovers = null,
  initialSellSignals = [],
  initialHygiene = null,
  initialWeeklyDigest = null,
  feeConfig = DEFAULT_LIQUIDATION_CONFIG,
}: OverviewViewProps) {
  const router = useRouter();
  const [cards, setCards] = useState<CardRow[]>(initialCards);
  const [history, setHistory] = useState<PortfolioHistoryPoint[]>(initialHistory);
  const [salesSummary, setSalesSummary] = useState<SalesSummary | null>(initialSalesSummary);
  const [valuationMode, setValuationMode] = useState<"gross" | "net">("gross");
  const [digestDismissed, setDigestDismissed] = useState(false);
  const [detailCard, setDetailCard] = useState<CardRow | null>(null);
  const [editingCard, setEditingCard] = useState<CardRow | null>(null);
  const [scannedDraft, setScannedDraft] = useState<ScannedCardDraft | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const summary = useMemo(() => {
    if (initialSummary && cards === initialCards) {
      return initialSummary;
    }
    return calculatePortfolioSummary(
      cards.map((c) => ({
        category: c.category,
        quantity: c.quantity,
        costBasisCents: c.costBasisCents,
        marketValueCents: c.marketValueCents,
      }))
    );
  }, [cards, initialCards, initialSummary]);

  const topCards = useMemo(
    () =>
      [...cards]
        .sort(
          (a, b) =>
            b.marketValueCents * b.quantity - a.marketValueCents * a.quantity
        )
        .slice(0, 5),
    [cards]
  );

  const recentCards = useMemo(
    () => [...cards].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5),
    [cards]
  );

  const binderRoi = useMemo(
    () => calculateBinderRoi(cards, collections),
    [cards, collections]
  );

  async function refreshCards() {
    const [cardsRes, historyRes, salesRes] = await Promise.all([
      fetch("/api/cards"),
      fetch("/api/portfolio/history"),
      fetch("/api/sales"),
    ]);
    if (cardsRes.ok) {
      const data = (await cardsRes.json()) as { cards: CardRow[] };
      setCards(data.cards);
    }
    if (historyRes.ok) {
      const historyData = (await historyRes.json()) as {
        history: PortfolioHistoryPoint[];
      };
      setHistory(historyData.history);
    }
    if (salesRes.ok) {
      const salesData = (await salesRes.json()) as { summary?: SalesSummary };
      if (salesData.summary) setSalesSummary(salesData.summary);
    }
    router.refresh();
  }

  const totalNetMarketValueCents = useMemo(
    () =>
      cards.reduce(
        (sum, c) =>
          sum + calculateNetProceedsCents(c.marketValueCents, c.quantity, feeConfig),
        0
      ),
    [cards, feeConfig]
  );

  const displayMarketValueCents =
    valuationMode === "net" ? totalNetMarketValueCents : summary.totalMarketValueCents;
  const displayGainLossCents = displayMarketValueCents - summary.totalCostBasisCents;
  const displayRoiPercent =
    summary.totalCostBasisCents > 0
      ? Number(((displayGainLossCents / summary.totalCostBasisCents) * 100).toFixed(2))
      : null;

  return (
    <AppShell
      title="Overview"
      subtitle="Portfolio valuation, category allocation, and market movers"
      collections={collections}
      onCardsChanged={refreshCards}
    >
      {initialWeeklyDigest && !digestDismissed && (
        <WeeklyDigestPanel
          digest={initialWeeklyDigest}
          onDismiss={() => setDigestDismissed(true)}
        />
      )}

      {/* Valuation Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Valuation mode"
          className="inline-flex h-9 items-center rounded-md border border-border bg-card p-0.5"
        >
          <button
            type="button"
            onClick={() => setValuationMode("gross")}
            aria-pressed={valuationMode === "gross"}
            className={`h-7 rounded-sm px-3 text-xs font-medium transition-colors ${
              valuationMode === "gross"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Gross Market
          </button>
          <button
            type="button"
            onClick={() => setValuationMode("net")}
            aria-pressed={valuationMode === "net"}
            className={`h-7 rounded-sm px-3 text-xs font-medium transition-colors ${
              valuationMode === "net"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Net Walk-Away
          </button>
        </div>
        {valuationMode === "net" && (
          <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
            Estimated payout after {feeConfig.feeRatePercent}% fees +{" "}
            {formatCents(feeConfig.shippingPerCardCents)}/lot shipping
          </Badge>
        )}
      </div>

      {/* Portfolio KPI Cards */}
      <PortfolioKpiGrid
        valuationMode={valuationMode}
        displayMarketValueCents={displayMarketValueCents}
        displayGainLossCents={displayGainLossCents}
        displayRoiPercent={displayRoiPercent}
        summary={summary}
        salesSummary={salesSummary}
        collectionsCount={collections.length}
      />

      {/* Main Split: History Chart (8 cols) + Category Breakdown (4 cols) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <PortfolioHistoryChart history={history} />
        </div>

        <Card className="lg:col-span-4">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3" aria-label="Category breakdown">
            {CATEGORIES.map((cat) => {
              const b = summary.byCategory[cat];
              const catPositive = b.gainLossCents >= 0;
              const share =
                summary.totalMarketValueCents > 0
                  ? Math.round((b.marketValueCents / summary.totalMarketValueCents) * 100)
                  : 0;
              return (
                <Link
                  key={cat}
                  href={`/collection?category=${cat}`}
                  className="block rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-sm transition-colors hover:border-amber-500/40 hover:bg-muted/60"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">{CATEGORY_LABELS[cat]}</p>
                      <p className="text-xs text-muted-foreground">{b.totalQuantity} cards</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold text-foreground">
                        {formatCents(b.marketValueCents)}
                      </p>
                      <p
                        className={`text-xs ${
                          catPositive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {catPositive ? "+" : ""}
                        {formatCents(b.gainLossCents)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-amber-500/80 transition-all dark:bg-amber-400/80"
                      style={{ width: `${share}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Tabbed Portfolio Insights */}
      <PortfolioInsightsTabs
        topCards={topCards}
        recentCards={recentCards}
        binderRoi={binderRoi}
        initialTopMovers={initialTopMovers}
        initialSellSignals={initialSellSignals}
        initialHygiene={initialHygiene}
        onSelectCard={(card) => setDetailCard(card)}
        onSelectCardById={(cardId) => {
          const matched = cards.find((c) => c.id === cardId);
          if (matched) setDetailCard(matched);
        }}
      />

      {detailCard && (
        <CardDetailDrawer
          card={detailCard}
          collectionName={
            detailCard.collectionId
              ? collections.find((c) => c.id === detailCard.collectionId)?.name ?? null
              : null
          }
          onClose={() => setDetailCard(null)}
          onEdit={(card) => {
            setDetailCard(null);
            setEditingCard(card);
            setScannedDraft(null);
            setShowAddModal(true);
          }}
          onCardUpdated={async (updated) => {
            setDetailCard(updated);
            await refreshCards();
          }}
          onCardSold={async () => {
            await refreshCards();
          }}
        />
      )}

      {showAddModal && (
        <AddEditCardModal
          card={editingCard}
          initialDraft={scannedDraft}
          collections={collections}
          existingCards={cards}
          enableRemoteDuplicateCheck
          onClose={() => {
            setShowAddModal(false);
            setEditingCard(null);
            setScannedDraft(null);
          }}
          onSaved={async () => {
            setShowAddModal(false);
            setScannedDraft(null);
            await refreshCards();
          }}
        />
      )}
    </AppShell>
  );
}
