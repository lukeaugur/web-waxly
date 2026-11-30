"use client";

import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { formatCents } from "@/lib/portfolio";
import type { PriceTickerItem } from "@/lib/tickerAndAth";

export function PriceTickerBanner() {
  const [items, setItems] = useState<PriceTickerItem[]>([]);

  useEffect(() => {
    let active = true;
    if (typeof fetch !== "function") return;

    fetch("/api/portfolio/ticker")
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data: { items?: PriceTickerItem[] } | null) => {
        if (!active || !data || !Array.isArray(data.items)) return;
        setItems(data.items);
      })
      .catch(() => {
        // Ignore transient ticker fetch failures
      });

    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;

  const repeated = [...items, ...items];

  return (
    <div
      aria-label="Vault price ticker"
      className="group mb-3 flex items-center overflow-hidden rounded-xl border border-border bg-card/90 text-xs shadow-sm"
    >
      <div className="z-10 flex shrink-0 items-center gap-1.5 border-r border-border bg-card px-3 py-1.5 font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
        <Activity className="h-3.5 w-3.5" />
        <span>24h Movers</span>
      </div>

      <div className="relative flex flex-1 overflow-hidden py-1.5">
        <div className="animate-waxly-marquee flex shrink-0 items-center gap-6 whitespace-nowrap px-4">
          {repeated.map((item, idx) => {
            const pos = item.deltaCents >= 0;
            return (
              <span
                key={`${item.cardId}-${idx}`}
                className="inline-flex items-center gap-1.5 tabular-nums"
              >
                <span className="font-medium text-foreground">{item.name}</span>
                <span className="text-muted-foreground">{formatCents(item.currentCents)}</span>
                <span
                  className={
                    pos
                      ? "font-semibold text-emerald-600 dark:text-emerald-400"
                      : "font-semibold text-rose-600 dark:text-rose-400"
                  }
                >
                  {pos ? "▲" : "▼"} {pos ? "+" : ""}
                  {formatCents(item.deltaCents)}
                  {item.deltaPercent !== null
                    ? ` (${pos ? "+" : ""}${item.deltaPercent}%)`
                    : ""}
                </span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
