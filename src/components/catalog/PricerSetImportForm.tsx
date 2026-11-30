"use client";

import { CATEGORIES, CATEGORY_LABELS, type CardCategory } from "@/lib/validation";

interface PricerSetItem {
  name: string;
  url: string;
}

interface PricerSetImportFormProps {
  pricerCategory: CardCategory;
  onCategoryChange: (cat: CardCategory) => void;
  pricerSearchQuery: string;
  onSearchQueryChange: (q: string) => void;
  pricerUrl: string;
  onUrlChange: (url: string) => void;
  pricerSearchResults: PricerSetItem[];
  busyKey: string | null;
  onSearch: () => void;
  onImportUrl: (url: string, nameOverride?: string) => void;
}

export function PricerSetImportForm({
  pricerCategory,
  onCategoryChange,
  pricerSearchQuery,
  onSearchQueryChange,
  pricerUrl,
  onUrlChange,
  pricerSearchResults,
  busyKey,
  onSearch,
  onImportUrl,
}: PricerSetImportFormProps) {
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-amber-400/25 bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
          Search or Import Set Checklist via waxly-pricer
        </span>
        <select
          aria-label="Pricer import category"
          value={pricerCategory}
          onChange={(e) => onCategoryChange(e.target.value as CardCategory)}
          className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={pricerSearchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          placeholder="Search set (e.g. 2023 Panini Select)..."
          aria-label="Search sets via Pricer"
          className="min-w-[200px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
        />
        <button
          type="button"
          disabled={busyKey !== null || !pricerSearchQuery.trim()}
          onClick={onSearch}
          className="rounded-lg border border-input bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-amber-400/50 disabled:opacity-50"
        >
          {busyKey === "pricer-search" ? "Searching..." : "Search Sets"}
        </button>
      </div>

      {pricerSearchResults.length > 0 && (
        <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
          {pricerSearchResults.map((item) => (
            <li
              key={item.url}
              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
            >
              <span className="truncate text-foreground">{item.name}</span>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => onImportUrl(item.url, item.name)}
                className="shrink-0 rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
              >
                Import Set
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <input
          type="url"
          value={pricerUrl}
          onChange={(e) => onUrlChange(e.target.value)}
          placeholder="Or paste checklist URL (https://...)..."
          aria-label="Checklist URL to import"
          className="min-w-[220px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
        />
        <button
          type="button"
          disabled={busyKey !== null || !pricerUrl.trim()}
          onClick={() => onImportUrl(pricerUrl)}
          className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
        >
          Import URL
        </button>
      </div>
    </div>
  );
}
