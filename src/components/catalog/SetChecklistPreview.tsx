"use client";

import { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { formatCents } from "@/lib/portfolio";
import type { CatalogCardWithSet } from "@/lib/setCatalog";

interface SetChecklistPreviewProps {
  setId: string;
  setName: string;
  onLoaded?: (cardCount: number) => void;
}

export function SetChecklistPreview({ setId, setName, onLoaded }: SetChecklistPreviewProps) {
  const [cards, setCards] = useState<CatalogCardWithSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          setId,
          autoCache: "true",
          limit: "60",
        });
        if (filter.trim()) params.set("q", filter.trim());
        const res = await fetch(`/api/catalog/sets/cards?${params.toString()}`);
        if (!res.ok) {
          throw new Error("Failed to load checklist");
        }
        const data = (await res.json()) as { cards?: CatalogCardWithSet[] };
        if (!active) return;
        const loaded = data.cards ?? [];
        setCards(loaded);
        if (!filter.trim() && loaded.length > 0) {
          onLoaded?.(loaded.length);
        }
      } catch {
        if (active) setError("Could not load checklist for this set.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [setId, filter, onLoaded]);

  return (
    <div
      aria-label={`Checklist preview for ${setName}`}
      className="border-t border-border bg-card/50 px-4 py-3"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground/90">
          Checklist Preview — {setName}
        </span>
        <div className="relative">
          <Search className="pointer-events-none absolute inset-y-0 start-2.5 my-auto h-3 w-3 text-muted-foreground" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter cards or #..."
            aria-label={`Filter cards in ${setName}`}
            className="w-44 rounded-lg border border-border bg-background py-1 pe-2.5 ps-7 text-xs text-foreground placeholder:text-muted-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading &amp; caching checklist...
        </div>
      ) : error ? (
        <p className="py-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : cards.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          No cards cached for this set{filter.trim() ? " matching that filter" : " yet"}.
        </p>
      ) : (
        <div className="grid max-h-64 gap-2 overflow-y-auto pe-1 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => (
            <div
              key={card.id}
              className="flex items-center gap-2.5 rounded-lg border border-border bg-background p-2 text-xs"
            >
              {card.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={card.imageUrl}
                  alt={card.name}
                  width={32}
                  height={44}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[5/7] w-8 shrink-0 rounded object-cover outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{card.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {card.cardNumber ? `#${card.cardNumber}` : "—"}
                  {card.rarity ? ` • ${card.rarity}` : ""}
                </p>
              </div>
              {card.marketValueCents > 0 && (
                <span className="shrink-0 font-medium tabular-nums text-amber-700 dark:text-amber-300">
                  {formatCents(card.marketValueCents)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
