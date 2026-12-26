export type AutoCaptureState =
  | "idle"
  | "too_dark"
  | "too_bright"
  | "moving"
  | "blurry"
  | "steady"
  | "recognizing"
  | "not_recognized"
  | "recognized";

export interface FrameMetrics {
  brightness: number;
  motionDiff: number;
  sharpness: number;
}

export interface CaptureReadinessThresholds {
  minBrightness: number;
  maxBrightness: number;
  maxMotionDiff: number;
  minSharpness: number;
}

export const DEFAULT_CAPTURE_THRESHOLDS: CaptureReadinessThresholds = {
  minBrightness: 15,
  maxBrightness: 252,
  maxMotionDiff: 9.5,
  minSharpness: 32,
};

/**
 * Computes average luminance, motion difference vs. the prior frame, and
 * Laplacian-variance sharpness for a grayscale luminance buffer (`Uint8ClampedArray`).
 */
export function computeFrameMetrics(
  currLuma: Uint8ClampedArray,
  prevLuma: Uint8ClampedArray | null,
  width: number,
  height: number
): FrameMetrics {
  const count = width * height;
  if (count === 0 || currLuma.length < count) {
    return { brightness: 0, motionDiff: 255, sharpness: 0 };
  }

  let lumSum = 0;
  let diffSum = 0;
  const hasPrev = Boolean(prevLuma && prevLuma.length >= count);

  for (let i = 0; i < count; i++) {
    const l = currLuma[i];
    lumSum += l;
    if (hasPrev && prevLuma) {
      diffSum += Math.abs(l - prevLuma[i]);
    }
  }

  // Laplacian variance on interior pixels detects out-of-focus / blurry frames
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  if (width >= 3 && height >= 3) {
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        const lap =
          currLuma[idx - 1] +
          currLuma[idx + 1] +
          currLuma[idx - width] +
          currLuma[idx + width] -
          4 * currLuma[idx];
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }
  }

  const meanLap = lapCount > 0 ? lapSum / lapCount : 0;
  const sharpness = lapCount > 0 ? lapSqSum / lapCount - meanLap * meanLap : 0;

  return {
    brightness: lumSum / count,
    motionDiff: hasPrev ? diffSum / count : 255,
    sharpness,
  };
}

/** Converts RGBA canvas `ImageData` bytes into a compact grayscale luminance buffer. */
export function rgbaToLuminance(rgba: Uint8ClampedArray, pixelCount: number): Uint8ClampedArray {
  const luma = new Uint8ClampedArray(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    luma[i] = Math.round(0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]);
  }
  return luma;
}

/** Evaluates whether the current video crop box is ready to auto-scan. */
export function evaluateCaptureReadiness(
  metrics: FrameMetrics,
  thresholds: CaptureReadinessThresholds = DEFAULT_CAPTURE_THRESHOLDS
): AutoCaptureState {
  if (metrics.brightness < thresholds.minBrightness) return "too_dark";
  if (metrics.brightness > thresholds.maxBrightness) return "too_bright";
  if (metrics.motionDiff > thresholds.maxMotionDiff) return "moving";
  if (metrics.sharpness < thresholds.minSharpness) return "blurry";
  return "steady";
}

export function getAutoCaptureMessage(state: AutoCaptureState): string {
  switch (state) {
    case "too_dark":
      return "Too dark — add more light to scan clearly.";
    case "too_bright":
      return "Too much glare — tilt card slightly away from light.";
    case "moving":
      return "Hold card steady inside the gold frame…";
    case "blurry":
      return "Out of focus — pull card back slightly or hold steady.";
    case "steady":
      return "Locked in — scanning card…";
    case "recognizing":
      return "Reading card & looking up match…";
    case "not_recognized":
      return "Card not auto-recognized — adjust placement/lighting or click Scan Card.";
    case "recognized":
      return "Card recognized!";
    case "idle":
    default:
      return "Hold a card inside the gold frame.";
  }
}
