"use client";

import { useMemo, useState } from "react";
import { LayoutGrid } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CardRow, CollectionRow } from "@/db/schema";
import { getCategoryLabel, type CustomCategoryDef } from "@/lib/categories";
import { formatCents } from "@/lib/portfolio";
import {
  computeTreemapLayout,
  getTreemapTileClasses,
  type TreemapItemInput,
} from "@/lib/treemap";

type TreemapGrouping = "cards" | "categories" | "binders";

interface VaultTreemapCardProps {
  cards: CardRow[];
  collections: CollectionRow[];
  customCategories?: CustomCategoryDef[];
  onSelectCard: (card: CardRow) => void;
}

function computeChangePct(marketCents: number, prev30dCents: number, costCents: number): number | null {
  if (prev30dCents > 0) {
    return Number((((marketCents - prev30dCents) / prev30dCents) * 100).toFixed(1));
  }
  if (costCents > 0) {
    return Number((((marketCents - costCents) / costCents) * 100).toFixed(1));
  }
  return null;
}

export function VaultTreemapCard({
  cards,
  collections,
  customCategories = [],
  onSelectCard,
}: VaultTreemapCardProps) {
  const [grouping, setGrouping] = useState<TreemapGrouping>("cards");

  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const collectionNames = useMemo(
    () => new Map(collections.map((c) => [c.id, c.name])),
    [collections]
  );

  const rects = useMemo(() => {
    let inputs: TreemapItemInput[] = [];

    if (grouping === "cards") {
      const sorted = [...cards]
        .filter((c) => c.marketValueCents * c.quantity > 0)
        .sort((a, b) => b.marketValueCents * b.quantity - a.marketValueCents * a.quantity);
      const top = sorted.slice(0, 18);
      const rest = sorted.slice(18);

      inputs = top.map((c) => {
        const totalMarket = c.marketValueCents * c.quantity;
        const totalPrev = c.prev30dCents * c.quantity;
        const totalCost = c.costBasisCents * c.quantity;
        return {
          id: c.id,
          label: c.name,
          sublabel: c.setName || getCategoryLabel(c.category, customCategories),
          valueCents: totalMarket,
          changePercent: computeChangePct(totalMarket, totalPrev, totalCost),
          cardId: c.id,
        };
      });

      if (rest.length > 0) {
        const restMarket = rest.reduce((s, c) => s + c.marketValueCents * c.quantity, 0);
        const restPrev = rest.reduce((s, c) => s + c.prev30dCents * c.quantity, 0);
        const restCost = rest.reduce((s, c) => s + c.costBasisCents * c.quantity, 0);
        inputs.push({
          id: "other-cards",
          label: `Other (${rest.length} cards)`,
          valueCents: restMarket,
          changePercent: computeChangePct(restMarket, restPrev, restCost),
        });
      }
    } else if (grouping === "categories") {
      const buckets = new Map<string, { market: number; prev: number; cost: number; qty: number }>();
      for (const c of cards) {
        const b = buckets.get(c.category) ?? { market: 0, prev: 0, cost: 0, qty: 0 };
        b.market += c.marketValueCents * c.quantity;
        b.prev += c.prev30dCents * c.quantity;
        b.cost += c.costBasisCents * c.quantity;
        b.qty += c.quantity;
        buckets.set(c.category, b);
      }
      inputs = Array.from(buckets.entries()).map(([cat, b]) => ({
        id: `cat:${cat}`,
        label: getCategoryLabel(cat, customCategories),
        sublabel: `${b.qty} cards`,
        valueCents: b.market,
        changePercent: computeChangePct(b.market, b.prev, b.cost),
      }));
    } else {
      const buckets = new Map<string, { market: number; prev: number; cost: number; qty: number }>();
      for (const c of cards) {
        const key = c.collectionId ?? "unassigned";
        const b = buckets.get(key) ?? { market: 0, prev: 0, cost: 0, qty: 0 };
        b.market += c.marketValueCents * c.quantity;
        b.prev += c.prev30dCents * c.quantity;
        b.cost += c.costBasisCents * c.quantity;
        b.qty += c.quantity;
        buckets.set(key, b);
      }
      inputs = Array.from(buckets.entries()).map(([key, b]) => ({
        id: `binder:${key}`,
        label: key === "unassigned" ? "Unassigned" : (collectionNames.get(key) ?? "Binder"),
        sublabel: `${b.qty} cards`,
        valueCents: b.market,
        changePercent: computeChangePct(b.market, b.prev, b.cost),
      }));
    }

    return computeTreemapLayout(inputs);
  }, [cards, grouping, customCategories, collectionNames]);

  if (rects.length === 0) return null;

  return (
    <Card className="mb-8" aria-label="Vault Concentration Treemap">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <LayoutGrid className="h-4 w-4 text-amber-400" />
            Vault Concentration Heatmap
          </CardTitle>
          <CardDescription>
            Sized by market value • colored by 30D change (or ROI when 30D history is pending)
          </CardDescription>
        </div>

        <div
          role="group"
          aria-label="Heatmap grouping"
          className="inline-flex rounded-xl border border-border bg-background p-1"
        >
          {(
            [
              { id: "cards", label: "Cards" },
              { id: "categories", label: "Games" },
              { id: "binders", label: "Binders" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={grouping === opt.id}
              onClick={() => setGrouping(opt.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                grouping === opt.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        <div className="relative h-64 w-full overflow-hidden rounded-xl border border-border bg-background">
          {rects.map((rect) => {
            const card = rect.cardId ? cardById.get(rect.cardId) : undefined;
            const showDetail = rect.width >= 12 && rect.height >= 16;
            const showSub = rect.width >= 18 && rect.height >= 26;
            const changeLabel =
              rect.changePercent !== null
                ? `${rect.changePercent >= 0 ? "+" : ""}${rect.changePercent}%`
                : "—";

            return (
              <button
                key={rect.id}
                type="button"
                disabled={!card}
                onClick={() => {
                  if (card) onSelectCard(card);
                }}
                title={`${rect.label} • ${formatCents(rect.valueCents)} (${rect.sharePercent}%) • ${changeLabel}`}
                style={{
                  left: `${rect.x}%`,
                  top: `${rect.y}%`,
                  width: `${rect.width}%`,
                  height: `${rect.height}%`,
                }}
                className={`absolute flex flex-col justify-between overflow-hidden border p-2 text-left transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  card ? "cursor-pointer" : "cursor-default"
                } ${getTreemapTileClasses(rect.changePercent)}`}
              >
                {showDetail && (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{rect.label}</p>
                      {showSub && rect.sublabel && (
                        <p className="truncate text-[11px] opacity-75">{rect.sublabel}</p>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between gap-1 text-xs tabular-nums">
                      <span className="font-semibold">{formatCents(rect.valueCents)}</span>
                      <span className="text-[11px] font-medium opacity-85">{changeLabel}</span>
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
