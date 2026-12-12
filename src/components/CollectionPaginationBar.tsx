"use client";

import { Button } from "@/components/ui/button";

interface CollectionPaginationBarProps {
  totalCount: number;
  pageSize: number;
  safePage: number;
  totalPages: number;
  itemLabel?: string;
  onPageSizeChange: (nextSize: number) => void;
  onPageChange: (nextPage: number) => void;
}

export function CollectionPaginationBar({
  totalCount,
  pageSize,
  safePage,
  totalPages,
  itemLabel = "cards",
  onPageSizeChange,
  onPageChange,
}: CollectionPaginationBarProps) {
  if (totalCount === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs text-muted-foreground">
      <span className="tabular-nums">
        Showing {pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1}–
        {pageSize === 0 ? totalCount : Math.min(safePage * pageSize, totalCount)} of{" "}
        {totalCount} {itemLabel}
      </span>
      <div className="flex items-center gap-2">
        <select
          value={String(pageSize === 0 && totalCount > 250 ? 250 : pageSize)}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          aria-label="Rows per page"
          className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="25">25 / page</option>
          <option value="50">50 / page</option>
          <option value="100">100 / page</option>
          <option value="250">250 / page</option>
          {totalCount <= 250 && <option value="0">All</option>}
        </select>
        {totalPages > 1 && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              className="h-8 px-2.5 text-xs"
            >
              Prev
            </Button>
            <span className="tabular-nums text-foreground">
              {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              className="h-8 px-2.5 text-xs"
            >
              Next
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
