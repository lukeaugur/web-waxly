"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CollectionRow } from "@/db/schema";
import {
  parseOcrTextToCardDraft,
  parseSlabBarcode,
  type ScannedCardDraft,
} from "@/lib/scanner";
import type { ScryfallSearchMatch } from "@/lib/scryfall";
import {
  buildCardAttributes,
  CATEGORIES,
  CATEGORY_LABELS,
  type CardCategory,
} from "@/lib/cardConstants";
import type { ScanMatchCandidate } from "@/app/api/scan/matches/route";
import { formatCents } from "@/lib/portfolio";
import {
  BatchScanStagingTray,
  type StagedScanItem,
  type StagedScanPreview,
} from "./BatchScanStagingTray";
import { ScannerActionBar } from "./scanner/ScannerActionBar";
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

  const [categoryHint, setCategoryHint] = useState<CardCategory>("mtg");
  const [scanning, setScanning] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [scanQueue, setScanQueue] = useState<StagedScanItem[]>([]);
  const [batchBinderId, setBatchBinderId] = useState("");
  const [committingBatch, setCommittingBatch] = useState(false);
  const [batchCostDefault, setBatchCostDefault] = useState<"unknown" | "pulled" | "estimated">(
    "unknown"
  );
  const [autoAttachArtwork, setAutoAttachArtwork] = useState(true);
  const [previewById, setPreviewById] = useState<Record<string, StagedScanPreview>>({});
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [status, setStatus] = useState<string>("Initializing camera...");
  const [error, setError] = useState<string | null>(null);
  const [matchPicker, setMatchPicker] = useState<{
    draft: ScannedCardDraft;
    matches: ScanMatchCandidate[];
  } | null>(null);

  const { videoRef, cameraReady, aiEnabled } = useWebcamStream({
    onStatus: setStatus,
    onError: setError,
  });

  useEffect(() => {
    if (scanQueue.length === 0) return;

    let ignore = false;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/scan/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            resolveImages: autoAttachArtwork,
            items: scanQueue.map((item) => ({
              id: item.id,
              category: item.category ?? categoryHint,
              name: item.name,
              setName: item.setName ?? "",
              cardNumber: item.cardNumber ?? "",
              condition: item.condition ?? "NM",
              collectionId: batchBinderId || null,
              year: item.year ?? null,
              imageUrl: item.imageUrl ?? null,
            })),
          }),
        });
        if (!res.ok || ignore) return;
        const data = (await res.json()) as {
          previews?: Array<StagedScanPreview & { id: string }>;
        };
        if (ignore || !Array.isArray(data.previews)) return;
        const next: Record<string, StagedScanPreview> = {};
        for (const p of data.previews) {
          next[p.id] = {
            willMerge: p.willMerge,
            existingQuantity: p.existingQuantity,
            imageUrl: p.imageUrl,
          };
        }
        setPreviewById(next);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }, 250);

    return () => {
      ignore = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [scanQueue, categoryHint, batchBinderId, autoAttachArtwork]);

  function captureFrameDataUrl(): string {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      throw new Error("Camera frame not ready yet");
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  }

  async function trySlabBarcode(
    dataUrl: string
  ): Promise<{ certNumber: string; company?: "PSA" | "BGS" | "CGC" } | null> {
    const origWarn = console.warn;
    const origError = console.error;
    const origDebug = console.debug;
    const filter =
      (fn: (...args: unknown[]) => void) =>
      (...args: unknown[]) => {
        if (typeof args[0] === "string" && args[0].includes("MultiFormatReader")) {
          return;
        }
        fn(...args);
      };

    console.warn = filter(origWarn);
    console.error = filter(origError);
    console.debug = filter(origDebug);

    try {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader();
      const result = await reader.decodeFromImageUrl(dataUrl);
      return parseSlabBarcode(result.getText());
    } catch {
      return null;
    } finally {
      console.warn = origWarn;
      console.error = origError;
      console.debug = origDebug;
    }
  }

  async function scanDataUrlLocal(
    dataUrl: string,
    sharedWorker?: {
      recognize: (img: string) => Promise<{ data: { text?: string } }>;
    }
  ): Promise<ScannedCardDraft> {
    const certInfo = await trySlabBarcode(dataUrl);

    let ocrInputs = [dataUrl];
    try {
      const preRes = await fetch("/api/scan/preprocess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: dataUrl }),
      });
      if (preRes.ok) {
        const zones = (await preRes.json()) as {
          titleZone?: string;
          numberZone?: string;
          fullNormalized?: string;
        };
        const zoneList = [zones.titleZone, zones.numberZone, zones.fullNormalized].filter(
          (z): z is string => Boolean(z)
        );
        if (zoneList.length > 0) ocrInputs = zoneList;
      }
    } catch {
      // Fall back to raw frame if preprocess endpoint is unavailable
    }

    let ownWorker: Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>> | null = null;
    const worker =
      sharedWorker ??
      (ownWorker = await (await import("tesseract.js")).createWorker("eng"));

    const texts: string[] = [];
    try {
      for (const img of ocrInputs) {
        const res = await worker.recognize(img);
        if (res.data.text) texts.push(res.data.text);
      }
    } finally {
      if (ownWorker) {
        await ownWorker.terminate();
      }
    }
    const text = texts.join("\n");

    const draft = parseOcrTextToCardDraft(text, categoryHint);
    if (certInfo) {
      draft.certNumber = certInfo.certNumber;
      draft.condition = "GRADED";
      if (certInfo.company) {
        draft.gradeCompany = certInfo.company;
      }
      draft.notes = `Cert #${certInfo.certNumber}`;

      setStatus(`Looking up slab cert #${certInfo.certNumber}...`);
      const certRes = await fetch(
        `/api/catalog/cert?cert=${encodeURIComponent(certInfo.certNumber)}&company=${encodeURIComponent(
          certInfo.company ?? draft.gradeCompany ?? ""
        )}`
      ).catch(() => null);

      if (certRes?.ok) {
        const certData = (await certRes.json()) as {
          matched?: boolean;
          company?: string;
          name?: string;
          setName?: string;
          cardNumber?: string;
          year?: number | null;
          gradeValue?: string;
        };
        if (certData.matched) {
          if (certData.name) draft.name = certData.name;
          if (certData.setName) draft.setName = certData.setName;
          if (certData.cardNumber) draft.cardNumber = certData.cardNumber;
          if (certData.year) draft.year = certData.year;
          if (certData.company) draft.gradeCompany = certData.company;
          if (certData.gradeValue) draft.gradeValue = certData.gradeValue;
        }
      }
    }

    if (categoryHint === "mtg" && draft.name.length >= 2) {
      setStatus(`Looking up "${draft.name}" on Scryfall...`);
      const res = await fetch(
        `/api/catalog/scryfall?q=${encodeURIComponent(draft.name)}`
      ).catch(() => null);
      if (res?.ok) {
        const data = (await res.json()) as { results?: ScryfallSearchMatch[] };
        const top = data.results?.[0];
        if (top) {
          draft.name = top.name;
          draft.setName = top.setName;
          draft.cardNumber = top.cardNumber;
          draft.year = top.year;
          draft.marketValueCents = top.usdCents ?? top.usdFoilCents ?? 0;
        }
      }
    }

    return draft;
  }

  async function handleLocalScan() {
    setScanning(true);
    setError(null);
    setMatchPicker(null);
    setStatus("Reading card text & barcode locally...");

    try {
      const dataUrl = captureFrameDataUrl();
      const draft = await scanDataUrlLocal(dataUrl);

      if (!batchMode && !draft.certNumber && draft.name.trim().length >= 2) {
        setStatus(`Searching matches for "${draft.name}"...`);
        const matchRes = await fetch(
          `/api/scan/matches?q=${encodeURIComponent(draft.name)}&category=${encodeURIComponent(categoryHint)}`
        ).catch(() => null);
        if (matchRes?.ok) {
          const matchData = (await matchRes.json()) as { matches?: ScanMatchCandidate[] };
          if (matchData.matches && matchData.matches.length > 1) {
            setMatchPicker({ draft, matches: matchData.matches });
            setStatus("Select the exact print below, or use your OCR draft.");
            return;
          }
          if (matchData.matches && matchData.matches.length === 1) {
            const m = matchData.matches[0];
            deliverScannedDraft({
              ...draft,
              category: m.category,
              name: m.name,
              setName: m.setName,
              cardNumber: m.cardNumber || draft.cardNumber,
              year: m.year ?? draft.year,
              marketValueCents: m.marketValueCents || draft.marketValueCents,
            });
            return;
          }
        }
      }

      deliverScannedDraft(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Local scan failed");
      setStatus("Try adjusting lighting or angle.");
    } finally {
      setScanning(false);
    }
  }

  function makeStagedItem(draft: ScannedCardDraft): StagedScanItem {
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return { ...draft, id };
  }

  function deliverScannedDraft(draft: ScannedCardDraft) {
    if (batchMode) {
      setScanQueue((prev) => [...prev, makeStagedItem(draft)]);
      setStatus(`Queued "${draft.name || "Untitled Card"}" (${scanQueue.length + 1} in batch)`);
    } else {
      onScanned(draft);
    }
  }

  async function readFileAsDataUrl(file: File): Promise<string> {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsDataURL(file);
    });
  }

  async function handleBatchFiles(files: FileList | File[]) {
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, 50);
    if (imageFiles.length === 0) return;

    setBatchMode(true);
    setScanning(true);
    setError(null);
    setBatchProgress({ current: 0, total: imageFiles.length });

    let batchOcrWorker: Awaited<
      ReturnType<typeof import("tesseract.js")["createWorker"]>
    > | null = null;

    try {
      for (let i = 0; i < imageFiles.length; i++) {
        const file = imageFiles[i];
        setBatchProgress({ current: i + 1, total: imageFiles.length });
        setStatus(`Batch scanning ${i + 1} / ${imageFiles.length}: ${file.name}`);
        const dataUrl = await readFileAsDataUrl(file);

        let draft: ScannedCardDraft | null = null;
        if (aiEnabled) {
          try {
            const res = await fetch("/api/scan/analyze", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ imageBase64: dataUrl }),
            });
            if (res.ok) {
              const data = (await res.json()) as { draft?: ScannedCardDraft };
              if (data.draft) draft = data.draft;
            }
          } catch {
            // Fall back to local OCR
          }
        }
        if (!draft) {
          if (!batchOcrWorker) {
            const { createWorker } = await import("tesseract.js");
            batchOcrWorker = await createWorker("eng");
          }
          draft = await scanDataUrlLocal(dataUrl, batchOcrWorker);
        }
        setScanQueue((prev) => [...prev, makeStagedItem(draft)]);
      }
      setStatus(`Batch complete: ${imageFiles.length} photo(s) queued in staging tray.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch image scan failed");
    } finally {
      if (batchOcrWorker) {
        await batchOcrWorker.terminate().catch(() => {});
      }
      setBatchProgress(null);
      setScanning(false);
    }
  }

  async function handleCommitBatch() {
    if (scanQueue.length === 0) return;
    setCommittingBatch(true);
    setError(null);
    try {
      for (const draft of scanQueue) {
        const cat = draft.category ?? categoryHint;
        const resolvedImageUrl = autoAttachArtwork
          ? (previewById[draft.id]?.imageUrl ?? draft.imageUrl ?? undefined)
          : (draft.imageUrl ?? undefined);
        const attributes = buildCardAttributes(cat, {
          player: draft.player,
          team: draft.team,
          parallel: draft.parallel,
          isRookie: draft.isRookie,
          gradeCompany: draft.gradeCompany,
          gradeValue: draft.gradeValue,
          certNumber: draft.certNumber,
          imageUrl: resolvedImageUrl,
        });

        const res = await fetch("/api/cards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            collectionId: batchBinderId || null,
            category: cat,
            name: draft.name.trim() || "Scanned Card",
            setName: draft.setName ?? "",
            cardNumber: draft.cardNumber ?? "",
            year: draft.year ?? null,
            condition: draft.condition ?? "NM",
            status: "vaulted",
            quantity: 1,
            imageUrl: resolvedImageUrl ?? null,
            costBasisCents:
              batchCostDefault === "estimated" ? (draft.marketValueCents ?? 0) : 0,
            costBasisSource:
              batchCostDefault === "pulled"
                ? "pulled"
                : batchCostDefault === "estimated" && (draft.marketValueCents ?? 0) > 0
                  ? "estimated"
                  : "unknown",
            marketValueCents: draft.marketValueCents ?? 0,
            attributes,
            notes: draft.notes ?? "",
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to save "${draft.name || "Scanned Card"}"`);
        }
      }

      setScanQueue([]);
      if (onBatchCommitted) {
        await onBatchCommitted();
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to commit batch");
    } finally {
      setCommittingBatch(false);
    }
  }

  async function handleAiScan() {
    setScanning(true);
    setError(null);
    setStatus("Analyzing card with Vision AI...");

    try {
      const dataUrl = captureFrameDataUrl();
      const res = await fetch("/api/scan/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: dataUrl, categoryHint }),
      });
      const data = (await res.json()) as { draft?: ScannedCardDraft; error?: string };
      if (!res.ok || !data.draft) {
        throw new Error(data.error || "Vision AI scan failed");
      }
      deliverScannedDraft(data.draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vision AI scan failed");
      setStatus("");
    } finally {
      setScanning(false);
    }
  }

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
            <select
              value={categoryHint}
              onChange={(e) => setCategoryHint(e.target.value as CardCategory)}
              className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
            <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground/90">
              <input
                type="checkbox"
                checked={batchMode}
                onChange={(e) => setBatchMode(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
              />
              Batch Mode
            </label>
          </div>
          {status && <span className="text-xs text-muted-foreground">{status}</span>}
        </div>

        <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-xl border border-border bg-background">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[78%] w-[34%] rounded-xl border-2 border-dashed border-amber-400/70 shadow-[0_0_0_9999px_rgba(9,9,11,0.45)]" />
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {matchPicker && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-background p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold text-foreground">
                Top Matches for &ldquo;{matchPicker.draft.name}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  deliverScannedDraft(matchPicker.draft);
                  setMatchPicker(null);
                }}
                className="text-xs font-medium text-amber-600 underline hover:text-amber-500 dark:text-amber-300"
              >
                Use Draft As-Is
              </button>
            </div>
            <div className="grid max-h-48 gap-1.5 overflow-y-auto overscroll-contain pr-1">
              {matchPicker.matches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    deliverScannedDraft({
                      ...matchPicker.draft,
                      category: m.category,
                      name: m.name,
                      setName: m.setName,
                      cardNumber: m.cardNumber,
                      year: m.year,
                      marketValueCents: m.marketValueCents || matchPicker.draft.marketValueCents,
                    });
                    setMatchPicker(null);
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

        {batchMode && scanQueue.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
              <span className="font-medium text-foreground/85">Default Cost Basis:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "unknown", label: "Leave Unknown" },
                    { id: "pulled", label: "$0 (Pack Pull)" },
                    { id: "estimated", label: "Match Sold Value" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBatchCostDefault(opt.id)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                      batchCostDefault === opt.id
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
            items={scanQueue}
            collections={collections}
            defaultCategory={categoryHint}
            batchBinderId={batchBinderId}
            committing={committingBatch}
            previewById={scanQueue.length === 0 ? {} : previewById}
            autoAttachArtwork={autoAttachArtwork}
            onAutoAttachArtworkChange={setAutoAttachArtwork}
            onBatchBinderChange={setBatchBinderId}
            onUpdateItem={(id, patch) =>
              setScanQueue((prev) =>
                prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
              )
            }
            onRemoveItem={(id) =>
              setScanQueue((prev) => prev.filter((item) => item.id !== id))
            }
            onCommit={() => void handleCommitBatch()}
          />
          </div>
        )}

        <ScannerActionBar
          fileInputRef={fileInputRef}
          scanning={scanning}
          cameraReady={cameraReady}
          aiEnabled={aiEnabled}
          batchProgress={batchProgress}
          onBatchFiles={(files) => void handleBatchFiles(files)}
          onClose={onClose}
          onPrimaryScan={() => void (aiEnabled ? handleAiScan() : handleLocalScan())}
          onLocalScan={() => void handleLocalScan()}
        />
      </div>
    </div>
  );
}
