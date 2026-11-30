"use client";

import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

const SELECT_CLASS =
  "h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={categoryFilter === "all" ? "secondary" : "ghost"}
          onClick={() => onCategoryFilterChange("all")}
          aria-pressed={categoryFilter === "all"}
          className={
            categoryFilter === "all"
              ? "h-8 bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 hover:bg-amber-500/20 dark:text-amber-300"
              : "h-8 text-muted-foreground"
          }
        >
          All
        </Button>
        {CATEGORIES.map((cat) => (
          <Button
            key={cat}
            type="button"
            size="sm"
            variant={categoryFilter === cat ? "secondary" : "ghost"}
            onClick={() => onCategoryFilterChange(cat)}
            aria-pressed={categoryFilter === cat}
            className={
              categoryFilter === cat
                ? "h-8 bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 hover:bg-amber-500/20 dark:text-amber-300"
                : "h-8 text-muted-foreground"
            }
          >
            {CATEGORY_LABELS[cat]}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search card, set, player..."
            aria-label="Search collection"
            className="h-9 w-56 pl-9"
          />
        </div>

        <select
          value={collectionFilter}
          onChange={(e) => onCollectionFilterChange(e.target.value)}
          aria-label="Filter by binder"
          className={SELECT_CLASS}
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
          className={SELECT_CLASS}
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
          className={SELECT_CLASS}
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
          className={SELECT_CLASS}
        >
          <option value="recent">Recently Updated</option>
          <option value="value">Market Value (High → Low)</option>
          <option value="gain">Gain / Loss (High → Low)</option>
          <option value="name">Name (A → Z)</option>
        </select>

        <div
          role="group"
          aria-label="Collection valuation mode"
          className="inline-flex h-9 items-center rounded-md border border-border bg-background p-0.5"
        >
          <button
            type="button"
            onClick={() => onValuationModeChange("gross")}
            aria-pressed={valuationMode === "gross"}
            className={`h-7 rounded-sm px-2.5 text-xs font-medium transition-colors ${
              valuationMode === "gross"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Gross
          </button>
          <button
            type="button"
            onClick={() => onValuationModeChange("net")}
            aria-pressed={valuationMode === "net"}
            className={`h-7 rounded-sm px-2.5 text-xs font-medium transition-colors ${
              valuationMode === "net"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Net Walk-Away
          </button>
        </div>

        <div
          role="group"
          aria-label="Collection view mode"
          className="inline-flex h-9 items-center rounded-md border border-border bg-background p-0.5"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("inventory")}
            aria-pressed={viewMode === "inventory"}
            className={`h-7 rounded-sm px-2.5 text-xs font-medium transition-colors ${
              viewMode === "inventory"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Inventory
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("sales")}
            aria-pressed={viewMode === "sales"}
            className={`h-7 rounded-sm px-2.5 text-xs font-medium transition-colors ${
              viewMode === "sales"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sales Ledger
          </button>
        </div>
      </div>
    </div>
  );
}
