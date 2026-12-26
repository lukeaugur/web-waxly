"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import {
  extractOcrCandidateQueries,
  parseOcrTextToCardDraft,
  parseSlabBarcode,
  type ScannedCardDraft,
} from "@/lib/scanner";
import { buildCardAttributes, type CardCategory } from "@/lib/cardConstants";
import type { DisambiguateCardResponse } from "@/lib/pricing/disambiguate";
import type { ScanMatchCandidate } from "@/app/api/scan/matches/route";
import type { StagedScanItem, StagedScanPreview } from "../BatchScanStagingTray";

export interface UseScannerPipelineOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  aiEnabled: boolean;
  onClose: () => void;
  onScanned: (draft: ScannedCardDraft) => void;
  onBatchCommitted?: () => void | Promise<void>;
  onStatus: (status: string) => void;
  onError: (error: string | null) => void;
}

function makeStagedItem(draft: ScannedCardDraft): StagedScanItem {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { ...draft, id };
}

async function readFileAsDataUrl(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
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

export function useScannerPipeline({
  videoRef,
  aiEnabled,
  onClose,
  onScanned,
  onBatchCommitted,
  onStatus,
  onError,
}: UseScannerPipelineOptions) {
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
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [matchPicker, setMatchPicker] = useState<{
    draft: ScannedCardDraft;
    matches: ScanMatchCandidate[];
  } | null>(null);
  const failedIdentifyCacheRef = useRef<Map<string, number>>(new Map());
  const searxngCooldownUntilRef = useRef(0);
  const mountedRef = useRef(true);
  const scanQueueLenRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    scanQueueLenRef.current = scanQueue.length;
  }, [scanQueue.length]);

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
    // Crop strictly to the centered gold card guide (34% x 78% + small 4% tilt margin)
    const margin = 0.04;
    const cropW = Math.min(video.videoWidth, Math.round(video.videoWidth * (0.34 + margin * 2)));
    const cropH = Math.min(video.videoHeight, Math.round(video.videoHeight * (0.78 + margin * 2)));
    const cropX = Math.max(0, Math.round((video.videoWidth - cropW) / 2));
    const cropY = Math.max(0, Math.round((video.videoHeight - cropH) / 2));

    const canvas = document.createElement("canvas");
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported");
    ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    return canvas.toDataURL("image/jpeg", 0.92);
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

    let ownWorker: Awaited<ReturnType<(typeof import("tesseract.js"))["createWorker"]>> | null =
      null;
    const worker =
      sharedWorker ?? (ownWorker = await (await import("tesseract.js")).createWorker("eng"));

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
    const candidateQueries = extractOcrCandidateQueries(text, draft.name, 4);
    draft.notes = draft.notes || "";
    if (certInfo) {
      draft.certNumber = certInfo.certNumber;
      draft.condition = "GRADED";
      if (certInfo.company) draft.gradeCompany = certInfo.company;
      draft.notes = `Cert #${certInfo.certNumber}`;

      onStatus(`Looking up slab cert #${certInfo.certNumber}...`);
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

    return Object.assign(draft, { _candidateQueries: candidateQueries });
  }

  function deliverScannedDraft(draft: ScannedCardDraft) {
    if (batchMode) {
      const nextLen = scanQueueLenRef.current + 1;
      scanQueueLenRef.current = nextLen;
      setScanQueue((prev) => [...prev, makeStagedItem(draft)]);
      onStatus(`Queued "${draft.name || "Untitled Card"}" (${nextLen} in batch)`);
    } else {
      onScanned(draft);
    }
  }

  async function lookupDraftMatches(
    draft: ScannedCardDraft & { _candidateQueries?: string[] }
  ): Promise<
    | { kind: "single"; draft: ScannedCardDraft }
    | { kind: "picker"; draft: ScannedCardDraft; matches: ScanMatchCandidate[] }
    | { kind: "none"; draft: ScannedCardDraft }
  > {
    if (draft.certNumber) {
      return { kind: "single", draft };
    }
    const queries =
      draft._candidateQueries && draft._candidateQueries.length > 0
        ? draft._candidateQueries
        : draft.name.trim().length >= 2
          ? [draft.name.trim()]
          : [];
    if (queries.length === 0) {
      return { kind: "none", draft };
    }

    const cleanQuery = queries[0];
    onStatus(`Searching matches for "${cleanQuery}"...`);
    for (const q of queries.slice(0, 4)) {
      const matchParams = new URLSearchParams({ q, category: categoryHint });
      if (draft.year) matchParams.set("year", String(draft.year));
      if (draft.setName?.trim()) matchParams.set("setName", draft.setName.trim());
      if (draft.cardNumber?.trim()) matchParams.set("cardNumber", draft.cardNumber.trim());

      const matchRes = await fetch(`/api/scan/matches?${matchParams.toString()}`).catch(() => null);

      if (matchRes?.ok) {
        const matchData = (await matchRes.json()) as { matches?: ScanMatchCandidate[] };
        if (matchData.matches && matchData.matches.length > 1) {
          return { kind: "picker", draft: { ...draft, name: q }, matches: matchData.matches };
        }
        if (matchData.matches && matchData.matches.length === 1) {
          const m = matchData.matches[0];
          return {
            kind: "single",
            draft: {
              ...draft,
              category: m.category,
              name: m.name,
              setName: m.setName,
              cardNumber: m.cardNumber || draft.cardNumber,
              year: m.year ?? draft.year,
              marketValueCents: m.marketValueCents || draft.marketValueCents,
            },
          };
        }
      }
    }

    // Fallback: free self-hosted SearXNG identification via /api/pricing/identify
    const nowMs = Date.now();
    const normalizedKey = `${categoryHint}|${cleanQuery.toLowerCase()}|${draft.cardNumber?.toLowerCase() ?? ""}`;
    const cachedFailUntil = failedIdentifyCacheRef.current.get(normalizedKey) ?? 0;
    if (cachedFailUntil > nowMs) {
      return { kind: "none", draft };
    }
    if (searxngCooldownUntilRef.current > nowMs) {
      const waitSec = Math.ceil((searxngCooldownUntilRef.current - nowMs) / 1000);
      onStatus(`SearXNG rate-limited — pausing web lookup for ${waitSec}s.`);
      return { kind: "none", draft };
    }

    onStatus(`Checking SearXNG for "${cleanQuery}"...`);
    const identifyRes = await fetch("/api/pricing/identify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: categoryHint,
        name: cleanQuery,
        setName: draft.setName || undefined,
        cardNumber: draft.cardNumber || undefined,
        year: draft.year ?? undefined,
      }),
    }).catch(() => null);

    if (identifyRes?.ok) {
      const identifyData = (await identifyRes.json()) as Partial<DisambiguateCardResponse>;

      if (identifyData.rateLimited) {
        const retrySec = Math.max(5, identifyData.retryAfterSeconds ?? 30);
        searxngCooldownUntilRef.current = Date.now() + retrySec * 1000;
        onStatus(`SearXNG rate-limited — pausing web lookup for ${retrySec}s.`);
        return { kind: "none", draft };
      }

      const candidates =
        identifyData.candidates && identifyData.candidates.length > 0
          ? identifyData.candidates
          : identifyData.match
            ? [
                {
                  name: cleanQuery,
                  setName: identifyData.match.setName ?? "",
                  cardNumber: identifyData.match.cardNumber ?? "",
                  year: identifyData.match.year,
                  parallel: undefined,
                  estimatedCents: identifyData.match.estimatedCents,
                },
              ]
            : [];

      if (identifyData.configured && candidates.length === 1) {
        const c = candidates[0];
        return {
          kind: "single",
          draft: {
            ...draft,
            name: c.name || draft.name,
            setName: c.setName || draft.setName,
            cardNumber: c.cardNumber || draft.cardNumber,
            year: c.year ?? draft.year,
            parallel: c.parallel || draft.parallel,
            marketValueCents: c.estimatedCents ?? draft.marketValueCents,
          },
        };
      }
      if (identifyData.configured && candidates.length > 1) {
        return {
          kind: "picker",
          draft,
          matches: candidates.slice(0, 5).map((c, idx) => ({
            id: `searxng-${idx}-${c.name}`,
            category: categoryHint,
            name: c.name,
            setName: c.setName,
            cardNumber: c.cardNumber,
            year: c.year,
            marketValueCents: c.estimatedCents ?? 0,
            imageUrl: null,
            source: "catalog",
          })),
        };
      }

      // Avoid spamming SearXNG with identical unrecognized OCR text while adjusting the card
      failedIdentifyCacheRef.current.set(normalizedKey, Date.now() + 60_000);
    }

    return { kind: "none", draft };
  }

  async function handleAutoScan(): Promise<"recognized" | "picker" | "not_recognized"> {
    if (batchMode || scanning) return "not_recognized";
    setScanning(true);
    onError(null);

    try {
      const dataUrl = captureFrameDataUrl();
      const draft = await scanDataUrlLocal(dataUrl);
      const outcome = await lookupDraftMatches(draft);

      if (outcome.kind === "picker") {
        setMatchPicker({ draft: outcome.draft, matches: outcome.matches });
        onStatus("Select the exact print below, or use your OCR draft.");
        return "picker";
      }

      if (outcome.kind === "single") {
        onStatus("Card recognized!");
        await new Promise((resolve) => setTimeout(resolve, 350));
        if (!mountedRef.current) return "not_recognized";
        deliverScannedDraft(outcome.draft);
        return "recognized";
      }

      return "not_recognized";
    } catch {
      return "not_recognized";
    } finally {
      setScanning(false);
    }
  }

  async function handleLocalScan() {
    setScanning(true);
    onError(null);
    setMatchPicker(null);
    onStatus("Reading card text & barcode locally...");

    try {
      const dataUrl = captureFrameDataUrl();
      const draft = await scanDataUrlLocal(dataUrl);

      if (!batchMode) {
        const outcome = await lookupDraftMatches(draft);
        if (outcome.kind === "picker") {
          setMatchPicker({ draft: outcome.draft, matches: outcome.matches });
          onStatus("Select the exact print below, or use your OCR draft.");
          return;
        }
        deliverScannedDraft(outcome.draft);
        return;
      }

      deliverScannedDraft(draft);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Local scan failed");
      onStatus("Try adjusting lighting or angle.");
    } finally {
      setScanning(false);
    }
  }

  async function handleBatchFiles(files: FileList | File[]) {
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, 50);
    if (imageFiles.length === 0) return;

    setBatchMode(true);
    setScanning(true);
    onError(null);
    setBatchProgress({ current: 0, total: imageFiles.length });

    let batchOcrWorker: Awaited<
      ReturnType<(typeof import("tesseract.js"))["createWorker"]>
    > | null = null;

    let queuedCount = 0;
    let failedCount = 0;
    try {
      for (let i = 0; i < imageFiles.length; i++) {
        const file = imageFiles[i];
        setBatchProgress({ current: i + 1, total: imageFiles.length });
        onStatus(`Batch scanning ${i + 1} / ${imageFiles.length}: ${file.name}`);
        try {
          const dataUrl = await readFileAsDataUrl(file);

          let draft: ScannedCardDraft | null = null;
          if (aiEnabled) {
            try {
              const res = await fetch("/api/scan/analyze", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ imageBase64: dataUrl, categoryHint }),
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
          queuedCount += 1;
        } catch {
          failedCount += 1;
        }
      }
      onStatus(
        failedCount > 0
          ? `Batch complete: ${queuedCount} queued, ${failedCount} failed.`
          : `Batch complete: ${queuedCount} photo(s) queued in staging tray.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "Batch image scan failed");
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
    onError(null);
    try {
      for (const draft of scanQueue) {
        const cat = draft.category ?? categoryHint;
        const resolvedImageUrl = autoAttachArtwork
          ? (previewById[draft.id]?.imageUrl ?? draft.imageUrl ?? undefined)
          : (draft.imageUrl ?? undefined);
        const attributes = {
          ...buildCardAttributes(cat, {
            player: draft.player,
            team: draft.team,
            parallel: draft.parallel,
            isRookie: draft.isRookie,
            gradeCompany: draft.gradeCompany,
            gradeValue: draft.gradeValue,
            certNumber: draft.certNumber,
            imageUrl: resolvedImageUrl,
          }),
          ...(draft.preGrade ? { preGrade: draft.preGrade } : {}),
        };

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
        // Remove each saved item immediately so retrying after a partial failure won't duplicate it.
        setScanQueue((prev) => prev.filter((item) => item.id !== draft.id));
      }

      if (onBatchCommitted) {
        await onBatchCommitted();
      } else {
        onClose();
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to commit batch");
    } finally {
      setCommittingBatch(false);
    }
  }

  async function handleAiScan() {
    setScanning(true);
    onError(null);
    onStatus("Analyzing card with Vision AI...");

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
      if (!batchMode) {
        const outcome = await lookupDraftMatches(data.draft);
        if (outcome.kind === "picker") {
          setMatchPicker({ draft: outcome.draft, matches: outcome.matches });
          onStatus("Select the exact print below, or use your Vision AI draft.");
          return;
        }
        deliverScannedDraft(outcome.draft);
        return;
      }
      deliverScannedDraft(data.draft);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Vision AI scan failed");
      onStatus("");
    } finally {
      setScanning(false);
    }
  }

  return {
    categoryHint,
    setCategoryHint,
    scanning,
    batchMode,
    setBatchMode,
    scanQueue,
    setScanQueue,
    batchBinderId,
    setBatchBinderId,
    committingBatch,
    batchCostDefault,
    setBatchCostDefault,
    autoAttachArtwork,
    setAutoAttachArtwork,
    previewById,
    batchProgress,
    matchPicker,
    setMatchPicker,
    deliverScannedDraft,
    handleAutoScan,
    handleLocalScan,
    handleBatchFiles,
    handleCommitBatch,
    handleAiScan,
  };
}
