"use client";

import { useEffect, useRef, useState } from "react";

interface UseWebcamStreamOptions {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

let inflightAiCheck: Promise<boolean> | null = null;

function checkScanAiEnabled(): Promise<boolean> {
  if (!inflightAiCheck) {
    inflightAiCheck = fetch("/api/scan/analyze")
      .then((res) => (res.ok ? (res.json() as Promise<{ aiEnabled?: boolean }>) : null))
      .then((data) => Boolean(data?.aiEnabled))
      .catch(() => false)
      .finally(() => {
        inflightAiCheck = null;
      });
  }
  return inflightAiCheck;
}

export function useWebcamStream({ onStatus, onError }: UseWebcamStreamOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onStatusRef = useRef(onStatus);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onStatusRef.current = onStatus;
    onErrorRef.current = onError;
  }, [onStatus, onError]);
  const [cameraReady, setCameraReady] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const enabled = await checkScanAiEnabled();
        if (!cancelled) setAiEnabled(enabled);

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Webcam access requires localhost or HTTPS in your browser.");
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
        if (cancelled) return;
        setCameraReady(true);
        onStatusRef.current("Align card inside the gold frame, then click Scan Card.");
      } catch (err) {
        if (!cancelled) {
          onErrorRef.current(err instanceof Error ? err.message : "Could not access webcam");
          onStatusRef.current("");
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

  return { videoRef, cameraReady, aiEnabled };
}
