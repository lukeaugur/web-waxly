"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SellSignalsPanel } from "@/components/SellSignalsPanel";
import { VaultHygienePanel } from "@/components/VaultHygienePanel";
import type { CardRow } from "@/db/schema";
import type { VaultHygieneReport } from "@/lib/hygiene";
import { formatCents } from "@/lib/portfolio";
import type { SellSignal } from "@/lib/sellSignals";

interface PortfolioInsightsTabsProps {
  recentCards: CardRow[];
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
                <span className="flex shrink-0 items-center gap-1.5 text-right tabular-nums">
                  <span className="flex flex-col leading-tight">
                    <span className="font-semibold text-foreground">
                      {formatCents(card.marketValueCents)}
                    </span>
                    {card.quantity > 1 && (
                      <span className="text-[11px] text-muted-foreground">
                        Total {formatCents(card.marketValueCents * card.quantity)}
                      </span>
                    )}
                  </span>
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

export function PortfolioInsightsTabs({
  recentCards,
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

  return (
    <Tabs defaultValue="recent" className="space-y-4">
      {showAlertsTab && (
        <TabsList className="flex-wrap">
          <TabsTrigger value="recent">Recently Updated</TabsTrigger>
          <TabsTrigger value="alerts" className="gap-1.5">
            Sell Signals
            {initialSellSignals.length > 0 && (
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {initialSellSignals.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>
      )}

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
