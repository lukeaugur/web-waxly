"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CollectionRow } from "@/db/schema";
import { getCategoryLabel, type CustomCategoryDef } from "@/lib/cardConstants";
import {
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CONDITIONS,
  TRIAGE_FILTER_LABELS,
  TRIAGE_FILTERS,
} from "@/lib/cardConstants";

interface CollectionToolbarProps {
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  activeCategories?: string[];
  customCategories?: CustomCategoryDef[];
  search: string;
  onSearchChange: (value: string) => void;
  collectionFilter: string;
  onCollectionFilterChange: (value: string) => void;
  collections: CollectionRow[];
  conditionFilter: string;
  onConditionFilterChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  triageFilter: string;
  onTriageFilterChange: (value: string) => void;
  sortBy: string;
  onSortByChange: (value: string) => void;
}

const SELECT_CLASS =
  "h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Category pills, search, binder/condition/status filters, and sort controls. */
export function CollectionToolbar({
  categoryFilter,
  onCategoryFilterChange,
  activeCategories = [],
  customCategories = [],
  search,
  onSearchChange,
  collectionFilter,
  onCollectionFilterChange,
  collections,
  conditionFilter,
  onConditionFilterChange,
  statusFilter,
  onStatusFilterChange,
  triageFilter,
  onTriageFilterChange,
  sortBy,
  onSortByChange,
}: CollectionToolbarProps) {
  return (
    <div className="border-b border-border bg-muted/30">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {activeCategories.length === 0 ? (
          <Link
            href="/settings"
            className="inline-flex h-8 items-center rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-medium text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
          >
            Configure games &amp; sports →
          </Link>
        ) : (
          <>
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
            {activeCategories.map((cat) => (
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
                {getCategoryLabel(cat, customCategories)}
              </Button>
            ))}
          </>
        )}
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
      </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 px-5 py-2.5">
        <span className="me-1 text-xs font-medium text-muted-foreground">Triage:</span>
        {TRIAGE_FILTERS.map((triageKey) => {
          const active = triageFilter === triageKey;
          return (
            <Button
              key={triageKey}
              type="button"
              size="sm"
              variant={active ? "secondary" : "ghost"}
              aria-pressed={active}
              onClick={() => onTriageFilterChange(active ? "all" : triageKey)}
              className={
                active
                  ? "h-7 bg-amber-500/15 px-2.5 text-xs text-amber-700 ring-1 ring-amber-500/30 hover:bg-amber-500/20 dark:text-amber-300"
                  : "h-7 px-2.5 text-xs text-muted-foreground"
              }
            >
              {TRIAGE_FILTER_LABELS[triageKey]}
            </Button>
          );
        })}
        {triageFilter !== "all" && (
          <button
            type="button"
            onClick={() => onTriageFilterChange("all")}
            className="ms-1 text-xs text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
