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
  Upload,
  X,
} from "lucide-react";
import type { CardRow, CollectionRow } from "@/db/schema";
import { calculateBinderRoi, type TopMoversResult } from "@/lib/analytics";
import type { WeeklyVaultDigest } from "@/lib/digest";
import type { VaultHygieneReport } from "@/lib/hygiene";
import {
  calculateNetProceedsCents,
  DEFAULT_LIQUIDATION_CONFIG,
  type LiquidationFeeConfig,
} from "@/lib/intelligence";
import { calculatePortfolioSummary, formatCents, type SalesSummary } from "@/lib/portfolio";
import type { PortfolioHistoryPoint } from "@/lib/portfolioHistory";
import type { ScannedCardDraft } from "@/lib/scanner";
import type { SellSignal } from "@/lib/sellSignals";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/validation";
import { AddEditCardModal } from "./AddEditCardModal";
import { AppShell } from "./AppShell";
import { CardDetailDrawer } from "./CardDetailDrawer";
import { CsvImportModal } from "./CsvImportModal";
import { PortfolioHistoryChart } from "./PortfolioHistoryChart";
import { WebcamScannerModal } from "./WebcamScannerModal";

interface OverviewViewProps {
  initialCards: CardRow[];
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
  const [showCsvModal, setShowCsvModal] = useState(false);

  const summary = useMemo(
    () =>
      calculatePortfolioSummary(
        cards.map((c) => ({
          category: c.category,
          quantity: c.quantity,
          costBasisCents: c.costBasisCents,
          marketValueCents: c.marketValueCents,
        }))
      ),
    [cards]
  );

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
      actions={
        <>
          <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/90 bg-zinc-950/85 px-3.5 py-2 text-sm font-medium text-zinc-100 shadow-lg backdrop-blur-md transition hover:border-zinc-500 hover:bg-zinc-900"
          >
            <Upload className="h-4 w-4 text-zinc-300" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-zinc-950/85 px-3.5 py-2 text-sm font-medium text-amber-300 shadow-lg backdrop-blur-md transition hover:border-amber-400 hover:bg-zinc-900"
          >
            <Camera className="h-4 w-4" />
            Scan Card
          </button>
          <button
            type="button"
            onClick={() => {
              setScannedDraft(null);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 shadow-lg shadow-amber-500/10 transition hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" />
            Add Card
          </button>
        </>
      }
    >
      {/* Weekly Vault Digest */}
      {initialWeeklyDigest && !digestDismissed && (
        <section
          aria-label="Weekly vault digest"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/5 px-5 py-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold text-amber-300">
              This Week ({initialWeeklyDigest.weekKey})
            </span>
            <span className="tabular-nums text-zinc-200">
              7D Change:{" "}
              <strong
                className={
                  initialWeeklyDigest.sevenDayDeltaCents >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }
              >
                {initialWeeklyDigest.sevenDayDeltaCents >= 0 ? "+" : ""}
                {formatCents(initialWeeklyDigest.sevenDayDeltaCents)}
                {initialWeeklyDigest.sevenDayDeltaPercent !== null
                  ? ` (${initialWeeklyDigest.sevenDayDeltaPercent >= 0 ? "+" : ""}${initialWeeklyDigest.sevenDayDeltaPercent}%)`
                  : ""}
              </strong>
            </span>
            {initialWeeklyDigest.topGainer && (
              <span className="text-zinc-300">
                Top Gainer:{" "}
                <strong className="text-emerald-400">
                  {initialWeeklyDigest.topGainer.name} (+
                  {formatCents(initialWeeklyDigest.topGainer.deltaCents)})
                </strong>
              </span>
            )}
            {initialWeeklyDigest.topLoser && (
              <span className="text-zinc-300">
                Top Loser:{" "}
                <strong className="text-rose-400">
                  {initialWeeklyDigest.topLoser.name} (
                  {formatCents(initialWeeklyDigest.topLoser.deltaCents)})
                </strong>
              </span>
            )}
            <span className="text-zinc-400">
              {initialWeeklyDigest.sellSignalsCount} sell signal(s) ·{" "}
              {initialWeeklyDigest.staleSyncCount} stale card(s)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDigestDismissed(true)}
            aria-label="Dismiss weekly digest"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Valuation Mode Toggle */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Valuation mode"
          className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/70 p-1"
        >
          <button
            type="button"
            onClick={() => setValuationMode("gross")}
            aria-pressed={valuationMode === "gross"}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              valuationMode === "gross"
                ? "bg-amber-400 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Gross Market
          </button>
          <button
            type="button"
            onClick={() => setValuationMode("net")}
            aria-pressed={valuationMode === "net"}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              valuationMode === "net"
                ? "bg-amber-400 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Net Walk-Away
          </button>
        </div>
        {valuationMode === "net" && (
          <span className="text-xs text-amber-300/90">
            Estimated payout after {feeConfig.feeRatePercent}% fees +{" "}
            {formatCents(feeConfig.shippingPerCardCents)}/lot shipping
          </span>
        )}
      </div>

      {/* Portfolio KPI Cards */}
      <section
        aria-label="Portfolio summary"
        className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            {valuationMode === "net" ? "Net Walk-Away Value" : "Market Value"}
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-white">
            {formatCents(displayMarketValueCents)}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">Cost Basis</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-200">
            {formatCents(summary.totalCostBasisCents)}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-zinc-400">
            Unrealized Gain / Loss
            {gainPositive ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
            )}
          </p>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              gainPositive ? "text-emerald-400" : "text-rose-400"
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
            <p className="mt-1 text-xs tabular-nums text-zinc-400">
              Realized:{" "}
              <span
                className={
                  salesSummary.realizedGainLossCents >= 0
                    ? "font-medium text-emerald-400"
                    : "font-medium text-rose-400"
                }
              >
                {salesSummary.realizedGainLossCents >= 0 ? "+" : ""}
                {formatCents(salesSummary.realizedGainLossCents)}
              </span>{" "}
              ({salesSummary.totalQuantitySold} sold)
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-zinc-400">
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            Total Cards
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-white">
            {summary.totalQuantity}{" "}
            <span className="text-sm font-normal text-zinc-400">
              ({summary.uniqueCards} unique • {collections.length} binders)
            </span>
          </p>
        </div>
      </section>

      {/* Category Breakdown */}
      <section
        aria-label="Category breakdown"
        className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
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
              className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3.5 text-sm transition hover:border-amber-400/40 hover:bg-zinc-900/70"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-zinc-200">{CATEGORY_LABELS[cat]}</p>
                  <p className="text-xs text-zinc-500">{b.totalQuantity} cards</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-semibold text-white">{formatCents(b.marketValueCents)}</p>
                  <p className={`text-xs ${catPositive ? "text-emerald-400" : "text-rose-400"}`}>
                    {catPositive ? "+" : ""}
                    {formatCents(b.gainLossCents)}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-amber-400/80 transition-all"
                  style={{ width: `${share}%` }}
                />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Portfolio Value History Chart */}
      <PortfolioHistoryChart history={history} />

      {/* Take-Profit Sell Signals */}
      {initialSellSignals.length > 0 && (
        <section
          aria-label="Sell signals"
          className="mb-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-emerald-300">
              <TrendingUp className="h-4 w-4" />
              Sell Signals (&ldquo;Take Profit&rdquo;)
            </h2>
            <span className="text-xs text-zinc-400">
              Cards up ≥25% (7D) or ≥2.0× cost basis
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {initialSellSignals.map((sig) => {
              const matchedCard = cards.find((c) => c.id === sig.cardId);
              return (
                <div
                  key={sig.cardId}
                  className="flex items-center justify-between rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        if (matchedCard) setDetailCard(matchedCard);
                      }}
                      className="text-left font-medium text-white hover:text-amber-300 hover:underline"
                    >
                      {sig.name}
                    </button>
                    <p className="text-xs text-emerald-400">{sig.reasons.join(" · ")}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-white">
                      {formatCents(sig.marketValueCents)}
                    </p>
                    <p className="text-[11px] text-emerald-400">
                      +{formatCents(sig.totalGainCents)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Vault Hygiene */}
      {initialHygiene &&
        (initialHygiene.zeroCostCount > 0 ||
          initialHygiene.zeroMarketCount > 0 ||
          initialHygiene.staleSyncCount > 0) && (
          <section
            aria-label="Vault hygiene"
            className="mb-8 rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">Vault Hygiene</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {initialHygiene.zeroCostCount > 0 && (
                  <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-amber-300">
                    {initialHygiene.zeroCostCount} missing cost basis
                  </span>
                )}
                {initialHygiene.zeroMarketCount > 0 && (
                  <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-rose-300">
                    {initialHygiene.zeroMarketCount} $0 market value
                  </span>
                )}
                {initialHygiene.staleSyncCount > 0 && (
                  <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-zinc-300">
                    {initialHygiene.staleSyncCount} stale (&gt;30D)
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {initialHygiene.items.map((item) => {
                const matched = cards.find((c) => c.id === item.cardId);
                return (
                  <button
                    key={item.cardId}
                    type="button"
                    onClick={() => {
                      if (matched) setDetailCard(matched);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-xs text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300"
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="text-[10px] text-zinc-500">
                      ({item.issues
                        .map((i) =>
                          i === "zero_cost"
                            ? "$0 cost"
                            : i === "zero_market"
                              ? "$0 value"
                              : "stale"
                        )
                        .join(", ")})
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

      {/* Top Value & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Trophy className="h-4 w-4 text-amber-400" />
              Highest Value Cards
            </h2>
            <Link
              href="/collection?sort=value"
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {topCards.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">
              No cards yet. Add or scan your first card above.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800/60">
              {topCards.map((card) => (
                <li key={card.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailCard(card)}
                        className="text-left font-medium text-zinc-100 transition hover:text-amber-300 hover:underline"
                      >
                        {card.name}
                      </button>
                      {card.quantity > 1 && (
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-300">
                          ×{card.quantity}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500">
                      {CATEGORY_LABELS[card.category]} • {card.setName || "Unlisted set"}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-semibold text-white">
                      {formatCents(card.marketValueCents * card.quantity)}
                    </span>
                    {card.quantity > 1 && (
                      <p className="text-[11px] text-zinc-500">
                        {formatCents(card.marketValueCents)} ea
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recently Updated</h2>
            <Link
              href="/collection"
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200"
            >
              Open collection <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentCards.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">No recent activity.</p>
          ) : (
            <ul className="divide-y divide-zinc-800/60">
              {recentCards.map((card) => (
                <li key={card.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <button
                      type="button"
                      onClick={() => setDetailCard(card)}
                      className="text-left font-medium text-zinc-100 transition hover:text-amber-300 hover:underline"
                    >
                      {card.name}
                    </button>
                    <p className="text-xs text-zinc-500">
                      {card.condition} • Qty {card.quantity}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-zinc-300">
                      {formatCents(card.marketValueCents * card.quantity)}
                    </span>
                    {card.quantity > 1 && (
                      <p className="text-[11px] text-zinc-500">
                        {formatCents(card.marketValueCents)} ea
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Top Movers & Binder ROI */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Top Movers (30D)</h2>
            <span className="text-xs text-zinc-500">Based on price snapshots</span>
          </div>
          {!initialTopMovers ||
          (initialTopMovers.gainers.length === 0 && initialTopMovers.losers.length === 0) ? (
            <p className="py-6 text-center text-sm text-zinc-500">
              Not enough price history yet. Daily syncs and price updates will surface movers here.
            </p>
          ) : (
            <div className="space-y-4">
              {initialTopMovers.gainers.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wider text-emerald-400">
                    Top Gainers
                  </p>
                  <ul className="divide-y divide-zinc-800/60">
                    {initialTopMovers.gainers.map((m) => (
                      <li key={m.cardId} className="flex items-center justify-between py-2 text-sm">
                        <div>
                          <p className="font-medium text-zinc-100">{m.name}</p>
                          <p className="text-xs text-zinc-500">{m.setName || "Unlisted set"}</p>
                        </div>
                        <span className="font-semibold tabular-nums text-emerald-400">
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
                  <p className="mb-2 text-xs font-medium uppercase tracking-wider text-rose-400">
                    Top Losers
                  </p>
                  <ul className="divide-y divide-zinc-800/60">
                    {initialTopMovers.losers.map((m) => (
                      <li key={m.cardId} className="flex items-center justify-between py-2 text-sm">
                        <div>
                          <p className="font-medium text-zinc-100">{m.name}</p>
                          <p className="text-xs text-zinc-500">{m.setName || "Unlisted set"}</p>
                        </div>
                        <span className="font-semibold tabular-nums text-rose-400">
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
        </section>

        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Binder &amp; Vault ROI</h2>
            <Link
              href="/binders"
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200"
            >
              Manage binders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {binderRoi.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">No binder data yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-800/60">
              {binderRoi.slice(0, 6).map((b) => {
                const pos = b.gainLossCents >= 0;
                return (
                  <li
                    key={b.collectionId ?? "unassigned"}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-zinc-100">{b.name}</p>
                      <p className="text-xs text-zinc-500">{b.totalQuantity} cards</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold text-white">{formatCents(b.marketValueCents)}</p>
                      <p className={`text-xs ${pos ? "text-emerald-400" : "text-rose-400"}`}>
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
        </section>
      </div>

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

      {showCsvModal && (
        <CsvImportModal
          onClose={() => setShowCsvModal(false)}
          onImported={async () => {
            setShowCsvModal(false);
            await refreshCards();
          }}
        />
      )}
    </AppShell>
  );
}
