"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CardRow, CollectionRow } from "@/db/schema";
import { calculateBinderRoi, type TopMoversResult } from "@/lib/analytics";
import type { VaultHygieneReport } from "@/lib/hygiene";
import {
  calculatePortfolioSummary,
  formatCents,
  type PortfolioSummary,
  type SalesSummary,
} from "@/lib/portfolio";
import type { PortfolioHistoryPoint } from "@/lib/portfolioHistory";
import type { SellSignal } from "@/lib/sellSignals";
import {
  getCategoryLabel,
  type CustomCategoryDef,
} from "@/lib/categories";
import { AppShell } from "./AppShell";
import { CategoryOnboardingCard } from "./settings/CategoryOnboardingCard";
const CardDetailDrawer = dynamic(
  () => import("./CardDetailDrawer").then((m) => m.CardDetailDrawer),
  { ssr: false }
);
import { PortfolioHistoryChart } from "./PortfolioHistoryChart";
import { PortfolioInsightsTabs } from "./overview/PortfolioInsightsTabs";
import { PortfolioKpiGrid } from "./overview/PortfolioKpiGrid";
import { VaultTreemapCard } from "./overview/VaultTreemapCard";

interface OverviewViewProps {
  initialCards: CardRow[];
  initialSummary?: PortfolioSummary;
  collections: CollectionRow[];
  initialHistory?: PortfolioHistoryPoint[];
  initialSalesSummary?: SalesSummary | null;
  initialTopMovers?: TopMoversResult | null;
  initialSellSignals?: SellSignal[];
  initialHygiene?: VaultHygieneReport | null;
  needsCategoryOnboarding?: boolean;
  activeCategories?: string[];
  customCategories?: CustomCategoryDef[];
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
  needsCategoryOnboarding = false,
  activeCategories = [],
  customCategories = [],
}: OverviewViewProps) {
  const router = useRouter();
  const [cards, setCards] = useState<CardRow[]>(initialCards);
  const [summaryState, setSummaryState] = useState<PortfolioSummary | null>(initialSummary ?? null);
  const [history, setHistory] = useState<PortfolioHistoryPoint[]>(initialHistory);
  const [salesSummary, setSalesSummary] = useState<SalesSummary | null>(initialSalesSummary);
  const [detailCard, setDetailCard] = useState<CardRow | null>(null);
  const [editingCard, setEditingCard] = useState<CardRow | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(
    needsCategoryOnboarding && initialCards.length === 0
  );
  const [activeCats, setActiveCats] = useState<string[]>(activeCategories);
  const [customCats, setCustomCats] = useState<CustomCategoryDef[]>(customCategories);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (summaryState) {
      return summaryState;
    }
    return calculatePortfolioSummary(
      cards.map((c) => ({
        category: c.category,
        quantity: c.quantity,
        costBasisCents: c.costBasisCents,
        marketValueCents: c.marketValueCents,
      }))
    );
  }, [cards, summaryState]);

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
      const data = (await cardsRes.json()) as {
        cards: CardRow[];
        summary?: PortfolioSummary;
      };
      setCards(data.cards);
      setSummaryState(data.summary ?? null);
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

  const visibleCategories = useMemo(() => {
    return Object.values(summary.byCategory)
      .filter((b) => b.cardCount > 0 || activeCats.includes(b.category))
      .sort((a, b) => b.marketValueCents - a.marketValueCents);
  }, [summary.byCategory, activeCats]);

  async function handleSaveOnboarding(
    patch: Record<string, string | undefined>,
    enabledIds: string[],
    nextCustom: CustomCategoryDef[]
  ) {
    setOnboardingError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setOnboardingError(body?.error || `Failed to save settings (HTTP ${res.status}).`);
        return;
      }
      setActiveCats(enabledIds);
      setCustomCats(nextCustom);
      setShowOnboarding(false);
      router.push("/collection");
      router.refresh();
    } catch {
      setOnboardingError("Network error while saving settings. Please try again.");
    }
  }

  return (
    <AppShell
      title={showOnboarding ? "Get Started" : "Overview"}
      subtitle={
        showOnboarding
          ? "Configure your TCG, Sports, and Entertainment categories to begin"
          : "Portfolio valuation, category allocation, and market movers"
      }
      collections={collections}
      existingCards={cards}
      enableRemoteDuplicateCheck
      editCard={editingCard}
      onEditCardClose={() => setEditingCard(null)}
      onCardsChanged={refreshCards}
      needsSetup={showOnboarding}
    >
      {showOnboarding ? (
        <CategoryOnboardingCard
          mode="onboarding"
          initialEnabled={activeCats}
          initialCustomCategories={customCats}
          errorMessage={onboardingError}
          onSaveCategories={handleSaveOnboarding}
        />
      ) : (
        <>
          {/* Portfolio KPI Cards */}
          <PortfolioKpiGrid
        displayMarketValueCents={summary.totalMarketValueCents}
        displayGainLossCents={summary.unrealizedGainLossCents}
        displayRoiPercent={summary.roiPercent}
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
            {visibleCategories.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-background px-4 py-6 text-center text-xs text-muted-foreground">
                No cards in your vault yet.{" "}
                <Link
                  href="/collection"
                  className="font-medium text-amber-700 hover:underline dark:text-amber-300"
                >
                  Add cards
                </Link>{" "}
                or{" "}
                <Link
                  href="/settings"
                  className="font-medium text-amber-700 hover:underline dark:text-amber-300"
                >
                  configure games
                </Link>
                .
              </div>
            ) : (
              visibleCategories.map((b) => {
                const cat = b.category;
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
                        <p className="font-medium text-foreground">
                          {getCategoryLabel(cat, customCats)}
                        </p>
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
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Vault Concentration Heatmap */}
      <VaultTreemapCard
        cards={cards}
        collections={collections}
        customCategories={customCats}
        onSelectCard={(card) => setDetailCard(card)}
      />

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
        </>
      )}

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
    </AppShell>
  );
}
