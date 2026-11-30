"use client";

import { useEffect, useRef, useState } from "react";

interface UseWebcamStreamOptions {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export function useWebcamStream({ onStatus, onError }: UseWebcamStreamOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);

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
        setCameraReady(true);
        onStatus("Align card inside the gold frame, then click Scan Card.");
      } catch (err) {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : "Could not access webcam");
          onStatus("");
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
    // Run once on modal mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { videoRef, cameraReady, aiEnabled };
}
