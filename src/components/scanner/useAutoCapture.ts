"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import {
  computeFrameMetrics,
  evaluateCaptureReadiness,
  getAutoCaptureMessage,
  rgbaToLuminance,
  type AutoCaptureState,
} from "./autoCapture";

interface UseAutoCaptureOptions {
  enabled: boolean;
  cameraReady: boolean;
  paused: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onTriggerScan: () => Promise<"recognized" | "picker" | "not_recognized">;
  onStatus: (message: string) => void;
}

const SAMPLE_WIDTH = 128;
const SAMPLE_HEIGHT = 176;
const POLL_INTERVAL_MS = 400;
const REQUIRED_STEADY_SAMPLES = 2; // ~800ms-1.2s steady before firing
const RETRY_COOLDOWN_MS = 2500;

/**
 * Monitors the gold card crop box inside the webcam stream and triggers local
 * OCR/barcode/SearXNG recognition once a card is held steady, sharp, and well-lit.
 */
export function useAutoCapture({
  enabled,
  cameraReady,
  paused,
  videoRef,
  onTriggerScan,
  onStatus,
}: UseAutoCaptureOptions) {
  const [captureState, setCaptureState] = useState<AutoCaptureState>("idle");
  const prevLumaRef = useRef<Uint8ClampedArray | null>(null);
  const steadyCountRef = useRef(0);
  const busyRef = useRef(false);
  const cooldownUntilRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const triggerRef = useRef(onTriggerScan);
  const statusRef = useRef(onStatus);

  useEffect(() => {
    triggerRef.current = onTriggerScan;
    statusRef.current = onStatus;
  }, [onTriggerScan, onStatus]);

  useEffect(() => {
    if (!enabled || !cameraReady || paused) {
      prevLumaRef.current = null;
      steadyCountRef.current = 0;
      return;
    }

    const timer = setInterval(() => {
      if (busyRef.current) return;
      if (Date.now() < cooldownUntilRef.current) return;

      const video = videoRef.current;
      if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return;

      if (!canvasRef.current) {
        const c = document.createElement("canvas");
        c.width = SAMPLE_WIDTH;
        c.height = SAMPLE_HEIGHT;
        canvasRef.current = c;
      }
      const ctx = canvasRef.current.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      // Crop to the centered gold card guide (34% width x 78% height)
      const cropW = video.videoWidth * 0.34;
      const cropH = video.videoHeight * 0.78;
      const cropX = (video.videoWidth - cropW) / 2;
      const cropY = (video.videoHeight - cropH) / 2;

      ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      const imageData = ctx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      const luma = rgbaToLuminance(imageData.data, SAMPLE_WIDTH * SAMPLE_HEIGHT);
      const metrics = computeFrameMetrics(luma, prevLumaRef.current, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      prevLumaRef.current = luma;

      const readiness = evaluateCaptureReadiness(metrics);
      if (readiness !== "steady") {
        steadyCountRef.current = 0;
        setCaptureState(readiness);
        statusRef.current(getAutoCaptureMessage(readiness));
        return;
      }

      steadyCountRef.current += 1;
      if (steadyCountRef.current < REQUIRED_STEADY_SAMPLES) {
        setCaptureState("steady");
        statusRef.current(getAutoCaptureMessage("steady"));
        return;
      }

      busyRef.current = true;
      steadyCountRef.current = 0;
      setCaptureState("recognizing");
      statusRef.current(getAutoCaptureMessage("recognizing"));

      void triggerRef
        .current()
        .then((outcome) => {
          if (outcome === "recognized") {
            setCaptureState("recognized");
            statusRef.current(getAutoCaptureMessage("recognized"));
          } else if (outcome === "picker") {
            setCaptureState("idle");
          } else {
            setCaptureState("not_recognized");
            statusRef.current(getAutoCaptureMessage("not_recognized"));
            cooldownUntilRef.current = Date.now() + RETRY_COOLDOWN_MS;
          }
        })
        .finally(() => {
          busyRef.current = false;
        });
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [enabled, cameraReady, paused, videoRef]);

  const effectiveState: AutoCaptureState =
    !enabled || !cameraReady ? "idle" : captureState;

  return { captureState: effectiveState, setCaptureState };
}
