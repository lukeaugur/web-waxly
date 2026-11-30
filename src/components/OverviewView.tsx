"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera,
  Layers,
  Plus,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { AddEditCardModal } from "./AddEditCardModal";
import { AppShell } from "./AppShell";
import { CardDetailDrawer } from "./CardDetailDrawer";
import { PortfolioHistoryChart } from "./PortfolioHistoryChart";
import { PriceTickerBanner } from "./PriceTickerBanner";
import { SellSignalsPanel } from "./SellSignalsPanel";
import { VaultHygienePanel } from "./VaultHygienePanel";
import { WebcamScannerModal } from "./WebcamScannerModal";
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
  const [showScannerModal, setShowScannerModal] = useState(false);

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

  const gainPositive = displayGainLossCents >= 0;

  return (
    <AppShell
      title="Overview"
      subtitle="Portfolio valuation, category allocation, and market movers"
      actions={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowScannerModal(true)}
            className="h-9 gap-1.5 border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
          >
            <Camera className="h-4 w-4" />
            Scan Card
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setScannedDraft(null);
              setShowAddModal(true);
            }}
            className="h-9 gap-1.5 font-semibold"
          >
            <Plus className="h-4 w-4" />
            Add Card
          </Button>
        </>
      }
    >
      <PriceTickerBanner />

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
      <section
        aria-label="Portfolio summary"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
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
                ({summary.uniqueCards} unique • {collections.length} binders)
              </span>
            </p>
          </CardContent>
        </Card>
      </section>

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
      <Tabs defaultValue="top" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="top" className="gap-1.5">
            <Trophy className="h-3.5 w-3.5" />
            Highest Value Cards
          </TabsTrigger>
          <TabsTrigger value="recent">Recently Updated</TabsTrigger>
          <TabsTrigger value="movers">Top Movers (30D)</TabsTrigger>
          <TabsTrigger value="binders">Binder &amp; Vault ROI</TabsTrigger>
          {(initialSellSignals.length > 0 || initialHygiene) && (
            <TabsTrigger value="alerts" className="gap-1.5">
              Alerts
              {initialSellSignals.length > 0 && (
                <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                  {initialSellSignals.length}
                </Badge>
              )}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="top">
          <Card className="py-5">
            <CardContent className="px-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                  <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  Highest Value Cards
                </h2>
                <Link
                  href="/collection?sort=value"
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {topCards.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No cards yet. Add or scan your first card above.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {topCards.map((card) => (
                    <li key={card.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailCard(card)}
                            className="text-left font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                          >
                            {card.name}
                          </button>
                          {card.quantity > 1 && (
                            <Badge variant="secondary" className="px-1.5 py-0 text-[10px] tabular-nums">
                              ×{card.quantity}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {CATEGORY_LABELS[card.category]} • {card.setName || "Unlisted set"}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="font-semibold text-foreground">
                          {formatCents(card.marketValueCents * card.quantity)}
                        </span>
                        {card.quantity > 1 && (
                          <p className="text-[11px] text-muted-foreground">
                            {formatCents(card.marketValueCents)} ea
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recent">
          <Card className="py-5">
            <CardContent className="px-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">Recently Updated</h2>
                <Link
                  href="/collection"
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
                >
                  Open collection <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {recentCards.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No recent activity.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {recentCards.map((card) => (
                    <li key={card.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <button
                          type="button"
                          onClick={() => setDetailCard(card)}
                          className="text-left font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                        >
                          {card.name}
                        </button>
                        <p className="text-xs text-muted-foreground">
                          {card.condition} • Qty {card.quantity}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="text-foreground">
                          {formatCents(card.marketValueCents * card.quantity)}
                        </span>
                        {card.quantity > 1 && (
                          <p className="text-[11px] text-muted-foreground">
                            {formatCents(card.marketValueCents)} ea
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movers">
          <Card className="py-5">
            <CardContent className="px-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">Top Movers (30D)</h2>
                <span className="text-xs text-muted-foreground">Based on price snapshots</span>
              </div>
              {!initialTopMovers ||
              (initialTopMovers.gainers.length === 0 && initialTopMovers.losers.length === 0) ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Not enough price history yet. Daily syncs and price updates will surface movers here.
                </p>
              ) : (
                <div className="space-y-4">
                  {initialTopMovers.gainers.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Top Gainers
                      </p>
                      <ul className="divide-y divide-border">
                        {initialTopMovers.gainers.map((m) => (
                          <li key={m.cardId} className="flex items-center justify-between py-2 text-sm">
                            <div>
                              <p className="font-medium text-foreground">{m.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {m.setName || "Unlisted set"}
                              </p>
                            </div>
                            <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                              +{formatCents(m.deltaCents)}
                              {m.deltaPercent !== null ? ` (+${m.deltaPercent}%)` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {initialTopMovers.losers.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-rose-600 dark:text-rose-400">
                        Top Losers
                      </p>
                      <ul className="divide-y divide-border">
                        {initialTopMovers.losers.map((m) => (
                          <li key={m.cardId} className="flex items-center justify-between py-2 text-sm">
                            <div>
                              <p className="font-medium text-foreground">{m.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {m.setName || "Unlisted set"}
                              </p>
                            </div>
                            <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                              {formatCents(m.deltaCents)}
                              {m.deltaPercent !== null ? ` (${m.deltaPercent}%)` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="binders">
          <Card className="py-5">
            <CardContent className="px-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">Binder &amp; Vault ROI</h2>
                <Link
                  href="/binders"
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
                >
                  Manage binders <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {binderRoi.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No binder data yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {binderRoi.slice(0, 6).map((b) => {
                    const pos = b.gainLossCents >= 0;
                    return (
                      <li
                        key={b.collectionId ?? "unassigned"}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium text-foreground">{b.name}</p>
                          <p className="text-xs text-muted-foreground">{b.totalQuantity} cards</p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-semibold text-foreground">
                            {formatCents(b.marketValueCents)}
                          </p>
                          <p
                            className={`text-xs ${
                              pos
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {pos ? "+" : ""}
                            {formatCents(b.gainLossCents)}
                            {b.roiPercent !== null ? ` (${pos ? "+" : ""}${b.roiPercent}%)` : ""}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {(initialSellSignals.length > 0 || initialHygiene) && (
          <TabsContent value="alerts" className="space-y-4">
            <SellSignalsPanel
              signals={initialSellSignals}
              onSelectCard={(cardId) => {
                const matched = cards.find((c) => c.id === cardId);
                if (matched) setDetailCard(matched);
              }}
            />
            {initialHygiene && (
              <VaultHygienePanel
                report={initialHygiene}
                onSelectCard={(cardId) => {
                  const matched = cards.find((c) => c.id === cardId);
                  if (matched) setDetailCard(matched);
                }}
              />
            )}
          </TabsContent>
        )}
      </Tabs>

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

      {showScannerModal && (
        <WebcamScannerModal
          collections={collections}
          onClose={() => setShowScannerModal(false)}
          onScanned={(draft) => {
            setShowScannerModal(false);
            setScannedDraft(draft);
            setShowAddModal(true);
          }}
          onBatchCommitted={async () => {
            setShowScannerModal(false);
            await refreshCards();
          }}
        />
      )}

    </AppShell>
  );
}
