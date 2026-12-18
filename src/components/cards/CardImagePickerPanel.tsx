"use client";

import { useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import type { ImageCandidate } from "@/lib/images/resolver";

interface CardImagePickerPanelProps {
  loading: boolean;
  saving: boolean;
  candidates: ImageCandidate[];
  tier2Configured: boolean;
  error: string | null;
  onSelect: (url: string) => void;
  onRetryWithTier2: () => void;
  onClose: () => void;
}

export function CardImagePickerPanel({
  loading,
  saving,
  candidates,
  tier2Configured,
  error,
  onSelect,
  onRetryWithTier2,
  onClose,
}: CardImagePickerPanelProps) {
  const [fallbackUrls, setFallbackUrls] = useState<Record<string, boolean>>({});
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});

  const visibleCandidates = candidates.filter((c) => !brokenUrls[c.url]);

  return (
    <div className="mb-5 rounded-2xl border border-border bg-card p-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Find Card Artwork
          </p>
          <p className="text-[11px] text-muted-foreground">
            Saves the selected image URL to your vault database (no image file stored on disk; cached by your browser).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close image picker"
          className="rounded-lg border border-border bg-background p-1 text-muted-foreground transition hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
          Searching Tier 1 catalogs...
        </div>
      ) : error ? (
        <p className="py-4 text-center text-xs text-rose-500">{error}</p>
      ) : visibleCandidates.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-xs text-muted-foreground">
            No matching artwork found in Tier 1 catalogs. For sports cards, configure Self-Hosted SearXNG (Tier 2 Web Search) in Configuration, or upload a local photo.
          </p>
          {tier2Configured && (
            <button
              type="button"
              disabled={saving}
              onClick={onRetryWithTier2}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              Search Web Images (Tier 2)
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto overscroll-contain pr-1">
            {visibleCandidates.map((candidate, index) => {
              const useThumb = Boolean(fallbackUrls[candidate.url] && candidate.thumbnailUrl);
              const activeSrc = useThumb ? (candidate.thumbnailUrl as string) : candidate.url;
              const isBestMatch =
                index === 0 && (candidate.confidenceScore ?? 0) >= 80;

              return (
                <button
                  key={candidate.url}
                  type="button"
                  disabled={saving}
                  onClick={() => onSelect(activeSrc)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-border bg-background p-1.5 text-left transition hover:border-amber-400/60 disabled:opacity-50"
                >
                  <div className="aspect-[5/7] w-full overflow-hidden rounded-md bg-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeSrc}
                      alt={candidate.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => {
                        if (!useThumb && candidate.thumbnailUrl) {
                          setFallbackUrls((prev) => ({ ...prev, [candidate.url]: true }));
                        } else {
                          setBrokenUrls((prev) => ({ ...prev, [candidate.url]: true }));
                        }
                      }}
                      className="h-full w-full object-cover outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {isBestMatch && (
                      <span className="inline-flex w-fit rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300">
                        Best Match
                      </span>
                    )}
                    <span className="inline-flex w-fit rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                      {candidate.sourceLabel}
                    </span>
                    {typeof candidate.confidenceScore === "number" && (
                      <span
                        className={`inline-flex w-fit rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                          candidate.confidenceTier === "high"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : candidate.confidenceTier === "medium"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {candidate.confidenceScore}%
                      </span>
                    )}
                  </div>
                  <span className="mt-0.5 line-clamp-1 text-[11px] font-medium text-foreground">
                    {candidate.title}
                  </span>
                  {candidate.subtitle && (
                    <span className="line-clamp-1 text-[10px] text-muted-foreground">
                      {candidate.subtitle}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {tier2Configured && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={onRetryWithTier2}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:border-amber-400/50 hover:text-foreground disabled:opacity-50"
              >
                <Search className="h-3 w-3" />
                Include Web Search (Tier 2)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
