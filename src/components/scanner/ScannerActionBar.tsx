"use client";

import type { RefObject } from "react";
import { Camera, ScanSearch, Sparkles, Upload } from "lucide-react";

interface ScannerActionBarProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  scanning: boolean;
  cameraReady: boolean;
  aiEnabled: boolean;
  batchProgress: { current: number; total: number } | null;
  onBatchFiles: (files: FileList) => void;
  onClose: () => void;
  onAiScan: () => void;
  onClipScan: () => void;
  onLocalScan: () => void;
}

export function ScannerActionBar({
  fileInputRef,
  scanning,
  cameraReady,
  aiEnabled,
  batchProgress,
  onBatchFiles,
  onClose,
  onAiScan,
  onClipScan,
  onLocalScan,
}: ScannerActionBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              onBatchFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <button
          type="button"
          disabled={scanning}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-input bg-card px-3 py-2 text-xs font-medium text-foreground hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300 disabled:opacity-40"
        >
          <Upload className="h-3.5 w-3.5" />
          {batchProgress
            ? `Scanning ${batchProgress.current}/${batchProgress.total}...`
            : "Upload Photos (Batch)"}
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground/90 hover:bg-muted"
        >
          Cancel
        </button>
        {aiEnabled && (
          <button
            type="button"
            disabled={!cameraReady || scanning}
            onClick={onAiScan}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-400/20 disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" />
            AI Vision Scan
          </button>
        )}
        <button
          type="button"
          disabled={!cameraReady || scanning}
          onClick={onClipScan}
          className="inline-flex items-center gap-2 rounded-lg border border-input bg-card px-4 py-2 text-sm font-medium text-foreground hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300 disabled:opacity-40"
        >
          <ScanSearch className="h-4 w-4" />
          Visual Match (CLIP)
        </button>
        <button
          type="button"
          disabled={!cameraReady || scanning}
          onClick={onLocalScan}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-40"
        >
          <Camera className="h-4 w-4" />
          {scanning ? "Scanning..." : "Scan Card (OCR)"}
        </button>
      </div>
    </div>
  );
}
