"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  History,
  ImagePlus,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface SyncJobItem {
  id: string;
  type: "price_sync" | "images_backfill";
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  progress: number;
  total: number;
  resultJson: string;
  error: string | null;
  createdAt?: number;
  updatedAt?: number;
}

interface SkippedCardDetail {
  cardId: string;
  name: string;
  reason: string;
}

interface ParsedSyncResult {
  totalCards?: number;
  checked?: number;
  updated?: number;
  skipped?: number;
  failed?: number;
  remainingStale?: number;
  processed?: number;
  skipReasons?: {
    locked?: number;
    fresh?: number;
    noData?: number;
    lowConfidencePreserved?: number;
  };
  skippedCards?: SkippedCardDetail[];
  errors?: string[];
}

interface SyncStatusIndicatorProps {
  onSyncCompleted?: () => void | Promise<void>;
}

function parseJobResult(raw: string): ParsedSyncResult | null {
  if (!raw || raw === "{}") return null;
  try {
    return JSON.parse(raw) as ParsedSyncResult;
  } catch {
    return null;
  }
}

function formatRelativeAge(tsMs?: number): string {
  if (!tsMs || !Number.isFinite(tsMs)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function formatJobTitle(type: SyncJobItem["type"]): string {
  if (type === "images_backfill") return "Image Backfill";
  return "Price Sync";
}

function formatJobSummary(job: SyncJobItem, parsed: ParsedSyncResult | null): string {
  if (job.status === "pending") return "Queued…";
  if (job.status === "running") {
    return job.total > 0 ? `${job.progress}/${job.total} checked` : "Running…";
  }
  if (job.status === "failed") {
    return job.error || "Sync failed";
  }
  if (job.status === "cancelled") {
    return job.total > 0
      ? `Cancelled after ${job.progress}/${job.total}`
      : "Cancelled by user";
  }
  if (!parsed) return "Completed";
  if (job.type === "images_backfill") {
    return `${parsed.updated ?? 0} updated, ${parsed.skipped ?? 0} skipped`;
  }
  const parts = [`${parsed.updated ?? 0} updated`, `${parsed.skipped ?? 0} skipped`];
  if ((parsed.failed ?? 0) > 0) parts.push(`${parsed.failed} failed`);
  if ((parsed.remainingStale ?? 0) > 0) parts.push(`${parsed.remainingStale} queued`);
  return parts.join(", ");
}

export function SyncStatusIndicator({ onSyncCompleted }: SyncStatusIndicatorProps) {
  const [jobs, setJobs] = useState<SyncJobItem[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [startingSync, setStartingSync] = useState<"price_sync" | "images_backfill" | null>(null);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);
  const [forceResync, setForceResync] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const wasActiveRef = useRef(false);

  const fetchJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/jobs", { signal: AbortSignal.timeout(8_000) });
      if (!res.ok) return;
      const data = (await res.json()) as { jobs?: SyncJobItem[] };
      if (Array.isArray(data.jobs)) {
        setJobs(data.jobs);
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    fetch("/api/jobs", { signal: AbortSignal.timeout(8_000) })
      .then((res) => (res.ok ? (res.json() as Promise<{ jobs?: SyncJobItem[] }>) : null))
      .then((data) => {
        if (!ignore && data && Array.isArray(data.jobs)) {
          setJobs(data.jobs);
        }
      })
      .catch(() => {
        // Ignore transient fetch errors on mount
      });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    function handleJobsUpdated() {
      void fetchJobs();
    }
    window.addEventListener("waxly:jobs-updated", handleJobsUpdated);
    return () => window.removeEventListener("waxly:jobs-updated", handleJobsUpdated);
  }, [fetchJobs]);

  const activeJob =
    jobs.find((j) => j.status === "running" || j.status === "pending") ?? null;
  const latestPriceJob = jobs.find((j) => j.type === "price_sync") ?? jobs[0] ?? null;
  const isActive = activeJob !== null;

  useEffect(() => {
    if (!isActive) return;
    const timer = setInterval(() => {
      void fetchJobs();
    }, 1500);
    return () => clearInterval(timer);
  }, [isActive, fetchJobs]);

  // Notify parent when a running job finishes
  useEffect(() => {
    if (isActive) {
      wasActiveRef.current = true;
      return;
    }
    if (wasActiveRef.current) {
      wasActiveRef.current = false;
      void onSyncCompleted?.();
    }
  }, [isActive, onSyncCompleted]);

  async function handleStartJob(type: "price_sync" | "images_backfill") {
    setStartingSync(type);
    setActionError(null);
    try {
      const payload =
        type === "price_sync" ? { type, force: forceResync } : { type };
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { job?: SyncJobItem; error?: string };
      if (!res.ok || !data.job) {
        throw new Error(
          data.error ||
            (type === "price_sync"
              ? "Failed to start price resync"
              : "Failed to start image backfill")
        );
      }
      setJobs((prev) => [data.job!, ...prev.filter((j) => j.id !== data.job!.id)]);
      window.dispatchEvent(new Event("waxly:jobs-updated"));
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : type === "price_sync"
            ? "Failed to start price resync"
            : "Failed to start image backfill"
      );
    } finally {
      setStartingSync(null);
    }
  }

  async function handleCancelActiveJob() {
    if (!activeJob) return;
    setCancellingJobId(activeJob.id);
    setActionError(null);
    try {
      const res = await fetch("/api/jobs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: activeJob.id, action: "cancel" }),
      });
      const data = (await res.json().catch(() => ({}))) as { job?: SyncJobItem; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to cancel job");
      }
      if (data.job) {
        setJobs((prev) => prev.map((j) => (j.id === data.job!.id ? data.job! : j)));
      } else {
        await fetchJobs();
      }
      window.dispatchEvent(new Event("waxly:jobs-updated"));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to cancel job");
    } finally {
      setCancellingJobId(null);
    }
  }

  let pillLabel = "Sync Log";
  let pillIcon = <History className="h-3.5 w-3.5" />;
  let pillTone = "border-border text-muted-foreground hover:text-foreground";

  if (activeJob) {
    pillLabel =
      activeJob.total > 0
        ? `Syncing ${activeJob.progress}/${activeJob.total}`
        : "Syncing…";
    pillIcon = <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />;
    pillTone = "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  } else if (latestPriceJob?.status === "failed") {
    pillLabel = "Sync Failed";
    pillIcon = <AlertCircle className="h-3.5 w-3.5 text-rose-500" />;
    pillTone = "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300";
  } else if (latestPriceJob?.status === "completed") {
    const age = formatRelativeAge(latestPriceJob.updatedAt ?? latestPriceJob.createdAt);
    pillLabel = age ? `Synced ${age}` : "Synced";
    pillIcon = <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />;
    pillTone = "border-border text-foreground/80 hover:border-amber-500/40";
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setDialogOpen(true);
          void fetchJobs();
        }}
        aria-label="Open sync log"
        className={`h-8 gap-1.5 text-xs font-medium ${pillTone}`}
      >
        {pillIcon}
        <span className="tabular-nums">{pillLabel}</span>
      </Button>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-amber-500" />
              Sync &amp; Activity Log
            </DialogTitle>
            <DialogDescription>
              Price sync runs automatically in the background. Trigger a manual price resync or
              image backfill (configurable confidence threshold, default 80%) anytime, or review recent runs below.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-2.5">
              {/* Price Sync Row */}
              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Price Sync</p>
                    <p className="text-[11px] text-muted-foreground">
                      Automatic background run; refreshes stale market values. Large batches are
                      paced automatically to avoid rate limits.
                    </p>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground/90">
                    <input
                      type="checkbox"
                      checked={forceResync}
                      onChange={(e) => setForceResync(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-input accent-amber-500"
                    />
                    <span>Force refresh already-fresh cards</span>
                  </label>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={startingSync !== null || isActive}
                  onClick={() => void handleStartJob("price_sync")}
                  className="h-8 shrink-0 gap-1.5 text-xs font-semibold"
                >
                  {startingSync === "price_sync" ||
                  activeJob?.type === "price_sync" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {activeJob?.type === "price_sync"
                    ? "Sync Running…"
                    : "Resync All Prices"}
                </Button>
              </div>

              {/* Card Artwork Row */}
              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">Image Backfill</p>
                  <p className="text-[11px] text-muted-foreground">
                    Auto-fills missing images above your configured confidence threshold (default
                    80%). Large batches are paced automatically to avoid rate limits and may take a
                    few minutes.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={startingSync !== null || isActive}
                  onClick={() => void handleStartJob("images_backfill")}
                  className="h-8 shrink-0 gap-1.5 text-xs font-medium"
                >
                  {startingSync === "images_backfill" ||
                  activeJob?.type === "images_backfill" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  {activeJob?.type === "images_backfill"
                    ? "Filling Images…"
                    : "Auto-Fill Missing Images"}
                </Button>
              </div>
            </div>

            {activeJob && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{formatJobTitle(activeJob.type)} in progress</span>
                  <div className="flex items-center gap-2">
                    {activeJob.total > 0 && (
                      <span className="tabular-nums">
                        {activeJob.progress} / {activeJob.total}
                      </span>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={cancellingJobId === activeJob.id}
                      onClick={() => void handleCancelActiveJob()}
                      className="h-7 px-2 text-xs text-rose-600 hover:border-rose-500/40 dark:text-rose-400"
                    >
                      {cancellingJobId === activeJob.id ? "Cancelling…" : "Cancel Sync"}
                    </Button>
                  </div>
                </div>
                {activeJob.total > 0 && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((activeJob.progress / activeJob.total) * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {actionError && (
              <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                {actionError}
              </p>
            )}

            <div className="max-h-72 space-y-2 overflow-y-auto overscroll-contain pr-1">
              {jobs.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No sync runs recorded yet. Click &ldquo;Resync All Prices&rdquo; to start one.
                </p>
              ) : (
                jobs.map((job) => {
                  const parsed = parseJobResult(job.resultJson);
                  const ts = job.updatedAt ?? job.createdAt;
  const statusTone =
    job.status === "completed"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : job.status === "failed"
        ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
        : job.status === "cancelled"
          ? "border-border bg-muted text-muted-foreground"
          : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300";

                  const isExpanded = expandedJobId === job.id;
                  const skippedCards = Array.isArray(parsed?.skippedCards)
                    ? parsed.skippedCards
                    : [];
                  const hasExpandableDetail =
                    job.status !== "pending" &&
                    job.status !== "running" &&
                    (skippedCards.length > 0 ||
                      (parsed?.skipped ?? 0) > 0 ||
                      (parsed?.errors?.length ?? 0) > 0 ||
                      Boolean(parsed?.skipReasons));

                  return (
                    <div
                      key={job.id}
                      className="overflow-hidden rounded-xl border border-border bg-card/60 text-xs"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedJobId((prev) => (prev === job.id ? null : job.id))
                        }
                        className="w-full px-3 py-2.5 text-start transition-colors hover:bg-muted/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            )}
                            <span className="font-semibold text-foreground">
                              {formatJobTitle(job.type)}
                            </span>
                            <Badge variant="outline" className={`text-[10px] ${statusTone}`}>
                              {job.status}
                            </Badge>
                          </div>
                          {ts && (
                            <span
                              className="text-[11px] text-muted-foreground"
                              suppressHydrationWarning
                            >
                              {new Date(ts).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 ps-5 text-muted-foreground">
                          {formatJobSummary(job, parsed)}
                        </p>
                      </button>

                      {isExpanded && (
                        <div className="space-y-2 border-t border-border/70 bg-background/60 px-3 py-2.5">
                          {parsed?.skipReasons && (
                            <p className="text-[11px] text-muted-foreground">
                              Skipped breakdown: {parsed.skipReasons.locked ?? 0} locked ·{" "}
                              {parsed.skipReasons.fresh ?? 0} fresh ·{" "}
                              {parsed.skipReasons.noData ?? 0} no data ·{" "}
                              {parsed.skipReasons.lowConfidencePreserved ?? 0} low-confidence kept
                            </p>
                          )}

                          {skippedCards.length > 0 ? (
                            <div className="space-y-1">
                              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                Skipped Cards ({skippedCards.length}
                                {(parsed?.skipped ?? 0) > skippedCards.length
                                  ? ` of ${parsed?.skipped}`
                                  : ""}
                                )
                              </p>
                              <ul className="max-h-40 space-y-1 overflow-y-auto overscroll-contain pe-1">
                                {skippedCards.map((item, idx) => (
                                  <li
                                    key={`${item.cardId}-${idx}`}
                                    className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-card px-2 py-1"
                                  >
                                    <Link
                                      href={`/collection?cardId=${encodeURIComponent(item.cardId)}`}
                                      onClick={() => setDialogOpen(false)}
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
                            <p className="text-[11px] text-muted-foreground">
                              No skipped cards in this run.
                            </p>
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
                })
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
