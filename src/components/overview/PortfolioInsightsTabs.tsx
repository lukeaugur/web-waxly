"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SellSignalsPanel } from "@/components/SellSignalsPanel";
import { VaultHygienePanel } from "@/components/VaultHygienePanel";
import type { CardRow } from "@/db/schema";
import type { BinderRoiItem, CardMover, TopMoversResult } from "@/lib/analytics";
import type { VaultHygieneReport } from "@/lib/hygiene";
import { formatCents } from "@/lib/portfolio";
import type { SellSignal } from "@/lib/sellSignals";
import { getCategoryLabel } from "@/lib/categories";

interface PortfolioInsightsTabsProps {
  topCards: CardRow[];
  recentCards: CardRow[];
  binderRoi: BinderRoiItem[];
  initialTopMovers: TopMoversResult | null;
  initialSellSignals: SellSignal[];
  initialHygiene: VaultHygieneReport | null;
  onSelectCard: (card: CardRow) => void;
  onSelectCardById: (cardId: string) => void;
}

function OverviewCardListTab({
  title,
  icon,
  href,
  linkLabel,
  emptyText,
  cards,
  showQuantityBadge,
  renderSubtitle,
  onSelectCard,
}: {
  title: string;
  icon?: ReactNode;
  href: string;
  linkLabel: string;
  emptyText: string;
  cards: CardRow[];
  showQuantityBadge?: boolean;
  renderSubtitle: (card: CardRow) => string;
  onSelectCard: (card: CardRow) => void;
}) {
  return (
    <Card className="py-5">
      <CardContent className="px-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            {icon}
            {title}
          </h2>
          <Link
            href={href}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
          >
            {linkLabel} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {cards.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul className="divide-y divide-border">
            {cards.map((card) => (
              <li key={card.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCard(card)}
                    className="truncate text-left font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:text-amber-300 dark:hover:text-amber-200"
                  >
                    {card.name}
                  </button>
                  {showQuantityBadge && card.quantity > 1 && (
                    <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums">
                      ×{card.quantity}
                    </Badge>
                  )}
                  <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                    {renderSubtitle(card)}
                  </span>
                </div>
                <span className="flex shrink-0 items-center gap-1 font-semibold tabular-nums text-foreground">
                  {formatCents(card.marketValueCents * card.quantity)}
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function MoverListSection({
  title,
  movers,
  positive,
}: {
  title: string;
  movers: CardMover[];
  positive: boolean;
}) {
  if (movers.length === 0) return null;
  const colorClass = positive
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-rose-600 dark:text-rose-400";
  const prefix = positive ? "+" : "";

  return (
    <div>
      <p className={`mb-2 text-xs font-medium uppercase tracking-wider ${colorClass}`}>{title}</p>
      <ul className="divide-y divide-border">
        {movers.map((m) => (
          <li key={m.cardId} className="flex items-center justify-between py-2 text-sm">
            <div>
              <p className="font-medium text-foreground">{m.name}</p>
              <p className="text-xs text-muted-foreground">{m.setName || "Unlisted set"}</p>
            </div>
            <span className={`font-semibold tabular-nums ${colorClass}`}>
              {prefix}
              {formatCents(m.deltaCents)}
              {m.deltaPercent !== null ? ` (${prefix}${m.deltaPercent}%)` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BinderRoiTab({ binderRoi }: { binderRoi: BinderRoiItem[] }) {
  return (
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
                    <p className="font-semibold text-foreground">{formatCents(b.marketValueCents)}</p>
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
  );
}

export function PortfolioInsightsTabs({
  topCards,
  recentCards,
  binderRoi,
  initialTopMovers,
  initialSellSignals,
  initialHygiene,
  onSelectCard,
  onSelectCardById,
}: PortfolioInsightsTabsProps) {
  const hasHygieneAlerts = Boolean(
    initialHygiene &&
      (initialHygiene.zeroCostCount > 0 ||
        initialHygiene.zeroMarketCount > 0 ||
        initialHygiene.staleSyncCount > 0)
  );
  const showAlertsTab = initialSellSignals.length > 0 || hasHygieneAlerts;
  const hasMovers =
    Boolean(initialTopMovers) &&
    ((initialTopMovers?.gainers.length ?? 0) > 0 || (initialTopMovers?.losers.length ?? 0) > 0);

  return (
    <Tabs defaultValue="top" className="space-y-4">
      <TabsList className="flex-wrap">
        <TabsTrigger value="top" className="gap-1.5">
          <Trophy className="h-3.5 w-3.5" />
          Highest Value Cards
        </TabsTrigger>
        <TabsTrigger value="recent">Recently Updated</TabsTrigger>
        <TabsTrigger value="movers">Top Movers (30D)</TabsTrigger>
        <TabsTrigger value="binders">Binder &amp; Vault ROI</TabsTrigger>
        {showAlertsTab && (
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
        <OverviewCardListTab
          title="Highest Value Cards"
          icon={<Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
          href="/collection?sort=value"
          linkLabel="View all"
          emptyText="No cards yet. Add or scan your first card above."
          cards={topCards}
          showQuantityBadge
          renderSubtitle={(c) => `${getCategoryLabel(c.category)} • ${c.setName || "Unlisted set"}`}
          onSelectCard={onSelectCard}
        />
      </TabsContent>

      <TabsContent value="recent">
        <OverviewCardListTab
          title="Recently Updated"
          href="/collection"
          linkLabel="Open collection"
          emptyText="No recent activity."
          cards={recentCards}
          renderSubtitle={(c) => `${c.condition} • Qty ${c.quantity}`}
          onSelectCard={onSelectCard}
        />
      </TabsContent>

      <TabsContent value="movers">
        <Card className="py-5">
          <CardContent className="px-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">Top Movers (30D)</h2>
              <span className="text-xs text-muted-foreground">Based on price snapshots</span>
            </div>
            {!hasMovers || !initialTopMovers ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Not enough price history yet. Daily syncs and price updates will surface movers here.
              </p>
            ) : (
              <div className="space-y-4">
                <MoverListSection title="Top Gainers" movers={initialTopMovers.gainers} positive />
                <MoverListSection
                  title="Top Losers"
                  movers={initialTopMovers.losers}
                  positive={false}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="binders">
        <BinderRoiTab binderRoi={binderRoi} />
      </TabsContent>

      {showAlertsTab && (
        <TabsContent value="alerts" className="space-y-4">
          <SellSignalsPanel signals={initialSellSignals} onSelectCard={onSelectCardById} />
          {initialHygiene && (
            <VaultHygienePanel report={initialHygiene} onSelectCard={onSelectCardById} />
          )}
        </TabsContent>
      )}
    </Tabs>
  );
}
