"use client";

import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { CollectionRow } from "@/db/schema";
import type { ScannedCardDraft } from "@/lib/scanner";
import { CATEGORIES, CATEGORY_LABELS, type CardCategory } from "@/lib/cardConstants";
import { formatCents } from "@/lib/portfolio";
import { BatchScanStagingTray } from "./BatchScanStagingTray";
import { ScannerActionBar } from "./scanner/ScannerActionBar";
import { useAutoCapture } from "./scanner/useAutoCapture";
import { useScannerPipeline } from "./scanner/useScannerPipeline";
import { useWebcamStream } from "./scanner/useWebcamStream";

interface WebcamScannerModalProps {
  collections?: CollectionRow[];
  onClose: () => void;
  onScanned: (draft: ScannedCardDraft) => void;
  onBatchCommitted?: () => void | Promise<void>;
}

export function WebcamScannerModal({
  collections = [],
  onClose,
  onScanned,
  onBatchCommitted,
}: WebcamScannerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<string>("Initializing camera...");
  const [error, setError] = useState<string | null>(null);
  const [autoCapture, setAutoCapture] = useState(true);

  const { videoRef, cameraReady, aiEnabled } = useWebcamStream({
    onStatus: setStatus,
    onError: setError,
  });

  const pipeline = useScannerPipeline({
    videoRef,
    aiEnabled,
    onClose,
    onScanned,
    onBatchCommitted,
    onStatus: setStatus,
    onError: setError,
  });

  const { captureState } = useAutoCapture({
    enabled: autoCapture && !pipeline.batchMode,
    cameraReady,
    paused: pipeline.scanning || Boolean(pipeline.matchPicker) || Boolean(error),
    videoRef,
    onTriggerScan: pipeline.handleAutoScan,
    onStatus: setStatus,
  });

  const frameBorderClass =
    captureState === "recognized"
      ? "border-2 border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.45),0_0_0_9999px_rgba(9,9,11,0.45)]"
      : captureState === "steady" || captureState === "recognizing"
        ? "border-2 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.35),0_0_0_9999px_rgba(9,9,11,0.45)]"
        : "border-2 border-dashed border-amber-400/70 shadow-[0_0_0_9999px_rgba(9,9,11,0.45)]";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan Card"
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-foreground">Scan Card via Webcam</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-foreground/90">Category Hint</label>
            <Select
              size="sm"
              value={pipeline.categoryHint}
              onChange={(e) => pipeline.setCategoryHint(e.target.value as CardCategory)}
              className="w-auto"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
            <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground/90">
              <input
                type="checkbox"
                checked={autoCapture && !pipeline.batchMode}
                disabled={pipeline.batchMode}
                onChange={(e) => setAutoCapture(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
              />
              Auto-Capture
            </label>
            <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground/90">
              <input
                type="checkbox"
                checked={pipeline.batchMode}
                onChange={(e) => pipeline.setBatchMode(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
              />
              Batch Mode
            </label>
          </div>
          {status && <span className="text-xs text-muted-foreground">{status}</span>}
        </div>

        <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-xl border border-border bg-background">
          <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className={`h-[78%] w-[34%] rounded-xl transition-colors duration-200 ${frameBorderClass}`} />
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {!aiEnabled && (
          <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            Tip: Local OCR works best on clean, well-lit cards. Enabling{" "}
            <a
              href="/settings?tab=scanner"
              onClick={onClose}
              className="font-semibold underline hover:text-amber-600 dark:hover:text-amber-100"
            >
              Vision AI in Configuration
            </a>{" "}
            significantly improves recognition for foils, Pokémon holos, and graded slabs.
          </div>
        )}

        {pipeline.matchPicker && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-background p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold text-foreground">
                Top Matches for &ldquo;{pipeline.matchPicker.draft.name}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  if (!pipeline.matchPicker) return;
                  pipeline.deliverScannedDraft(pipeline.matchPicker.draft);
                  pipeline.setMatchPicker(null);
                }}
                className="text-xs font-medium text-amber-600 underline hover:text-amber-500 dark:text-amber-300"
              >
                Use Draft As-Is
              </button>
            </div>
            <div className="grid max-h-48 gap-1.5 overflow-y-auto overscroll-contain pr-1">
              {pipeline.matchPicker.matches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (!pipeline.matchPicker) return;
                    pipeline.deliverScannedDraft({
                      ...pipeline.matchPicker.draft,
                      category: m.category,
                      name: m.name,
                      setName: m.setName,
                      cardNumber: m.cardNumber,
                      year: m.year,
                      marketValueCents: m.marketValueCents || pipeline.matchPicker.draft.marketValueCents,
                    });
                    pipeline.setMatchPicker(null);
                  }}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-left text-xs transition hover:border-amber-400/60"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{m.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {m.setName} {m.cardNumber ? `#${m.cardNumber}` : ""}{" "}
                      {m.year ? `(${m.year})` : ""}
                    </p>
                  </div>
                  {m.marketValueCents > 0 && (
                    <span className="shrink-0 font-semibold tabular-nums text-amber-600 dark:text-amber-300">
                      {formatCents(m.marketValueCents)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {pipeline.batchMode && pipeline.scanQueue.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
              <span className="font-medium text-foreground/85">Default Cost Basis:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "unknown", label: "Leave Unknown" },
                    { id: "pulled", label: "$0 (Pack Pull)" },
                    { id: "estimated", label: "Match Market Value" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => pipeline.setBatchCostDefault(opt.id)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                      pipeline.batchCostDefault === opt.id
                        ? "border-amber-400/60 bg-amber-400/15 text-amber-700 dark:text-amber-300"
                        : "border-input bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <BatchScanStagingTray
              items={pipeline.scanQueue}
              collections={collections}
              defaultCategory={pipeline.categoryHint}
              batchBinderId={pipeline.batchBinderId}
              committing={pipeline.committingBatch}
              previewById={pipeline.scanQueue.length === 0 ? {} : pipeline.previewById}
              autoAttachArtwork={pipeline.autoAttachArtwork}
              onAutoAttachArtworkChange={pipeline.setAutoAttachArtwork}
              onBatchBinderChange={pipeline.setBatchBinderId}
              onUpdateItem={(id, patch) =>
                pipeline.setScanQueue((prev) =>
                  prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
                )
              }
              onRemoveItem={(id) =>
                pipeline.setScanQueue((prev) => prev.filter((item) => item.id !== id))
              }
              onCommit={() => void pipeline.handleCommitBatch()}
            />
          </div>
        )}

        <ScannerActionBar
          fileInputRef={fileInputRef}
          scanning={pipeline.scanning}
          cameraReady={cameraReady}
          aiEnabled={aiEnabled}
          batchProgress={pipeline.batchProgress}
          onBatchFiles={(files) => void pipeline.handleBatchFiles(files)}
          onClose={onClose}
          onPrimaryScan={() =>
            void (aiEnabled ? pipeline.handleAiScan() : pipeline.handleLocalScan())
          }
          onLocalScan={() => void pipeline.handleLocalScan()}
        />
      </div>
    </div>
  );
}
