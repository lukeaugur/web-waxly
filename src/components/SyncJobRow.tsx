"use client";

import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ParsedSyncResult, SyncJobItem } from "./SyncStatusIndicator";

interface SyncJobRowProps {
  job: SyncJobItem;
  parsed: ParsedSyncResult | null;
  isExpanded: boolean;
  onToggleExpand: (jobId: string) => void;
  onNavigateCard: () => void;
  formatJobTitle: (type: SyncJobItem["type"]) => string;
  formatJobSummary: (job: SyncJobItem, parsed: ParsedSyncResult | null) => string;
}

export function SyncJobRow({
  job,
  parsed,
  isExpanded,
  onToggleExpand,
  onNavigateCard,
  formatJobTitle,
  formatJobSummary,
}: SyncJobRowProps) {
  const ts = job.updatedAt ?? job.createdAt;
  const statusTone =
    job.status === "completed"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : job.status === "failed"
        ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
        : job.status === "cancelled"
          ? "border-border bg-muted text-muted-foreground"
          : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300";

  const skippedCards = Array.isArray(parsed?.skippedCards) ? parsed.skippedCards : [];
  const hasExpandableDetail =
    job.status !== "pending" &&
    job.status !== "running" &&
    (skippedCards.length > 0 ||
      (parsed?.skipped ?? 0) > 0 ||
      (parsed?.errors?.length ?? 0) > 0 ||
      Boolean(parsed?.skipReasons));

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card/60 text-xs">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => onToggleExpand(job.id)}
        className="w-full px-3 py-2.5 text-start transition-colors hover:bg-muted/40"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="font-semibold text-foreground">{formatJobTitle(job.type)}</span>
            <Badge variant="outline" className={`text-[10px] ${statusTone}`}>
              {job.status}
            </Badge>
          </div>
          {ts && (
            <span className="text-[11px] text-muted-foreground" suppressHydrationWarning>
              {new Date(ts).toLocaleString()}
            </span>
          )}
        </div>
        <p className="mt-1 ps-5 text-muted-foreground">{formatJobSummary(job, parsed)}</p>
      </button>

      {isExpanded && (
        <div className="space-y-2 border-t border-border/70 bg-background/60 px-3 py-2.5">
          {parsed?.skipReasons && (
            <p className="text-[11px] text-muted-foreground">
              Skipped breakdown: {parsed.skipReasons.locked ?? 0} locked ·{" "}
              {parsed.skipReasons.fresh ?? 0} fresh · {parsed.skipReasons.noData ?? 0} no data ·{" "}
              {parsed.skipReasons.lowConfidencePreserved ?? 0} low-confidence kept
            </p>
          )}

          {skippedCards.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Skipped Cards ({skippedCards.length}
                {(parsed?.skipped ?? 0) > skippedCards.length ? ` of ${parsed?.skipped}` : ""})
              </p>
              <ul className="max-h-40 space-y-1 overflow-y-auto overscroll-contain pe-1">
                {skippedCards.map((item, idx) => (
                  <li
                    key={`${item.cardId}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-card px-2 py-1"
                  >
                    <Link
                      href={`/collection?cardId=${encodeURIComponent(item.cardId)}`}
                      onClick={onNavigateCard}
                      className="truncate font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                    >
                      {item.name}
                    </Link>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {item.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : hasExpandableDetail && (parsed?.skipped ?? 0) > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Per-card skip details were not recorded for this older run.
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">No skipped cards in this run.</p>
          )}

          {parsed?.errors && parsed.errors.length > 0 && (
            <ul className="list-disc space-y-0.5 ps-4 text-[11px] text-rose-600 dark:text-rose-400">
              {parsed.errors.slice(0, 5).map((errLine, idx) => (
                <li key={idx} className="truncate">
                  {errLine}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
