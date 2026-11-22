"use client";

import { Search } from "lucide-react";
import type { CollectionRow } from "@/db/schema";
import {
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
} from "@/lib/validation";

interface CollectionToolbarProps {
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  collectionFilter: string;
  onCollectionFilterChange: (value: string) => void;
  collections: CollectionRow[];
  conditionFilter: string;
  onConditionFilterChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  sortBy: string;
  onSortByChange: (value: string) => void;
  valuationMode: "gross" | "net";
  onValuationModeChange: (mode: "gross" | "net") => void;
  viewMode: "inventory" | "sales";
  onViewModeChange: (mode: "inventory" | "sales") => void;
}

/** Category pills, search, binder/condition/status filters, sort, valuation, and view toggles. */
export function CollectionToolbar({
  categoryFilter,
  onCategoryFilterChange,
  search,
  onSearchChange,
  collectionFilter,
  onCollectionFilterChange,
  collections,
  conditionFilter,
  onConditionFilterChange,
  statusFilter,
  onStatusFilterChange,
  sortBy,
  onSortByChange,
  valuationMode,
  onValuationModeChange,
  viewMode,
  onViewModeChange,
}: CollectionToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-zinc-900/70 px-5 py-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onCategoryFilterChange("all")}
          aria-pressed={categoryFilter === "all"}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            categoryFilter === "all"
              ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
              : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          }`}
        >
          All
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onCategoryFilterChange(cat)}
            aria-pressed={categoryFilter === cat}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              categoryFilter === cat
                ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search card, set, player..."
            aria-label="Search collection"
            className="rounded-lg border border-zinc-700/80 bg-zinc-950 py-1.5 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
          />
        </div>

        <select
          value={collectionFilter}
          onChange={(e) => onCollectionFilterChange(e.target.value)}
          aria-label="Filter by binder"
          className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
        >
          <option value="all">All Binders</option>
          <option value="unassigned">Unassigned</option>
          {collections.map((col) => (
            <option key={col.id} value={col.id}>
              {col.name}
            </option>
          ))}
        </select>

        <select
          value={conditionFilter}
          onChange={(e) => onConditionFilterChange(e.target.value)}
          aria-label="Filter by condition"
          className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
        >
          <option value="all">All Conditions</option>
          {CONDITIONS.map((cond) => (
            <option key={cond} value={cond}>
              {cond}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          aria-label="Filter by status"
          className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
        >
          <option value="all">All Statuses</option>
          {CARD_STATUSES.map((st) => (
            <option key={st} value={st}>
              {CARD_STATUS_LABELS[st]}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => onSortByChange(e.target.value)}
          aria-label="Sort cards"
          className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
        >
          <option value="recent">Recently Updated</option>
          <option value="value">Market Value (High → Low)</option>
          <option value="gain">Gain / Loss (High → Low)</option>
          <option value="name">Name (A → Z)</option>
        </select>

        <div
          role="group"
          aria-label="Collection valuation mode"
          className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
        >
          <button
            type="button"
            onClick={() => onValuationModeChange("gross")}
            aria-pressed={valuationMode === "gross"}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              valuationMode === "gross"
                ? "bg-amber-400 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Gross
          </button>
          <button
            type="button"
            onClick={() => onValuationModeChange("net")}
            aria-pressed={valuationMode === "net"}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              valuationMode === "net"
                ? "bg-amber-400 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Net Walk-Away
          </button>
        </div>

        <div
          role="group"
          aria-label="Collection view mode"
          className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("inventory")}
            aria-pressed={viewMode === "inventory"}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "inventory"
                ? "bg-amber-400 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Inventory
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("sales")}
            aria-pressed={viewMode === "sales"}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "sales"
                ? "bg-amber-400 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Sales Ledger
          </button>
        </div>
      </div>
    </div>
  );
}
