"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Sparkles, X } from "lucide-react";
import {
  parseOcrTextToCardDraft,
  parseSlabBarcode,
  type ScannedCardDraft,
} from "@/lib/scanner";
import type { ScryfallSearchMatch } from "@/lib/scryfall";
import { CATEGORIES, type CardCategory } from "@/lib/validation";

interface WebcamScannerModalProps {
  onClose: () => void;
  onScanned: (draft: ScannedCardDraft) => void;
}

export function WebcamScannerModal({ onClose, onScanned }: WebcamScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [categoryHint, setCategoryHint] = useState<CardCategory>("mtg");
  const [cameraReady, setCameraReady] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<string>("Initializing camera...");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const aiRes = await fetch("/api/scan/analyze").catch(() => null);
        if (aiRes?.ok) {
          const data = (await aiRes.json()) as { aiEnabled?: boolean };
          if (!cancelled) setAiEnabled(Boolean(data.aiEnabled));
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "Webcam access requires localhost or HTTPS in your browser."
          );
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraReady(true);
        setStatus("Align card inside the gold frame, then click Scan Card.");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not access webcam");
          setStatus("");
        }
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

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

  async function handleLocalScan() {
    setScanning(true);
    setError(null);
    setStatus("Reading card text & barcode locally...");

    try {
      const dataUrl = captureFrameDataUrl();
      const certInfo = await trySlabBarcode(dataUrl);

      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      const {
        data: { text },
      } = await worker.recognize(dataUrl);
      await worker.terminate();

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

      onScanned(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Local scan failed");
      setStatus("Try adjusting lighting or angle.");
    } finally {
      setScanning(false);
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
      onScanned(data.draft);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-white">Scan Card via Webcam</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-zinc-300">Category Hint</label>
            <select
              value={categoryHint}
              onChange={(e) => setCategoryHint(e.target.value as CardCategory)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-amber-400/60 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === "mtg"
                    ? "Magic: The Gathering"
                    : c.charAt(0).toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </div>
          {status && <span className="text-xs text-zinc-400">{status}</span>}
        </div>

        <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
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
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          {aiEnabled && (
            <button
              type="button"
              disabled={!cameraReady || scanning}
              onClick={() => void handleAiScan()}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm font-medium text-amber-300 hover:bg-amber-400/20 disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4" />
              AI Vision Scan
            </button>
          )}
          <button
            type="button"
            disabled={!cameraReady || scanning}
            onClick={() => void handleLocalScan()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-40"
          >
            <Camera className="h-4 w-4" />
            {scanning ? "Scanning..." : "Scan Card (OCR)"}
          </button>
        </div>
      </div>
    </div>
  );
}
