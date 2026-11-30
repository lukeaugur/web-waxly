"use client";

import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SellSignalsPanel } from "@/components/SellSignalsPanel";
import { VaultHygienePanel } from "@/components/VaultHygienePanel";
import type { CardRow } from "@/db/schema";
import type { BinderRoiItem, TopMoversResult } from "@/lib/analytics";
import type { VaultHygieneReport } from "@/lib/hygiene";
import { formatCents } from "@/lib/portfolio";
import type { SellSignal } from "@/lib/sellSignals";
import { CATEGORY_LABELS } from "@/lib/validation";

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
                          onClick={() => onSelectCard(card)}
                          className="text-left font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:text-amber-300 dark:hover:text-amber-700"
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
                        onClick={() => onSelectCard(card)}
                        className="text-left font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:text-amber-300 dark:hover:text-amber-700"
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
          <SellSignalsPanel signals={initialSellSignals} onSelectCard={onSelectCardById} />
          {initialHygiene && (
            <VaultHygienePanel report={initialHygiene} onSelectCard={onSelectCardById} />
          )}
        </TabsContent>
      )}
    </Tabs>
  );
}
