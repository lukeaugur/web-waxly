"use client";

import type { CatalogSetRow } from "@/db/schema";
import { formatSetTypeBadge } from "@/lib/setBrowser";

interface SetAutocompleteDropdownProps {
  sets: CatalogSetRow[];
  onSelect: (set: CatalogSetRow) => void;
  onClose: () => void;
}

export function SetAutocompleteDropdown({
  sets,
  onSelect,
  onClose,
}: SetAutocompleteDropdownProps) {
  if (sets.length === 0) return null;

  return (
    <div className="mt-1 max-h-44 overflow-y-auto overscroll-contain rounded-lg border border-input bg-background p-1 shadow-xl">
      <div className="flex items-center justify-between px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>Catalog Sets</span>
        <button
          type="button"
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Close
        </button>
      </div>
      {sets.map((s) => {
        const badge = formatSetTypeBadge(s.setType);
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelect(s)}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="min-w-0 truncate">
              {s.name}{" "}
              <span className="font-mono text-[10px] uppercase text-muted-foreground">
                ({s.setCode})
              </span>
              {badge && (
                <span className="ml-1.5 rounded border border-amber-400/30 bg-amber-400/10 px-1 py-0 text-[10px] text-amber-700 dark:text-amber-300">
                  {badge}
                </span>
              )}
            </span>
            <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
              {s.releaseYear ?? ""}
              {s.cardCount > 0 ? ` • ${s.cardCount}c` : ""}
              {s.installed ? " • Cached" : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}
