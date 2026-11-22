"use client";

interface CollectionPaginationBarProps {
  totalCount: number;
  pageSize: number;
  safePage: number;
  totalPages: number;
  onPageSizeChange: (nextSize: number) => void;
  onPageChange: (nextPage: number) => void;
}

export function CollectionPaginationBar({
  totalCount,
  pageSize,
  safePage,
  totalPages,
  onPageSizeChange,
  onPageChange,
}: CollectionPaginationBarProps) {
  if (totalCount === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 px-5 py-3 text-xs text-zinc-400">
      <span className="tabular-nums">
        Showing {pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1}–
        {pageSize === 0 ? totalCount : Math.min(safePage * pageSize, totalCount)} of{" "}
        {totalCount} cards
      </span>
      <div className="flex items-center gap-2">
        <select
          value={String(pageSize)}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          aria-label="Rows per page"
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
        >
          <option value="25">25 / page</option>
          <option value="50">50 / page</option>
          <option value="100">100 / page</option>
          <option value="0">All</option>
        </select>
        {totalPages > 1 && (
          <>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-amber-400/50 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="tabular-nums text-zinc-300">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-amber-400/50 disabled:opacity-40"
            >
              Next
            </button>
          </>
        )}
      </div>
    </div>
  );
}
