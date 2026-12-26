import { describe, expect, it } from "vitest";
import {
  computeFrameMetrics,
  evaluateCaptureReadiness,
  getAutoCaptureMessage,
  rgbaToLuminance,
} from "../autoCapture";

function makeCheckerLuma(width: number, height: number, a: number, b: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      buf[y * width + x] = (x + y) % 2 === 0 ? a : b;
    }
  }
  return buf;
}

describe("autoCapture helpers", () => {
  it("converts RGBA pixels to grayscale luminance", () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
    const luma = rgbaToLuminance(rgba, 2);
    expect(Array.from(luma)).toEqual([255, 0]);
  });

  it("classifies dark, bright, moving, blurry, and steady frames", () => {
    const w = 10;
    const h = 10;

    const dark = makeCheckerLuma(w, h, 10, 20);
    expect(evaluateCaptureReadiness(computeFrameMetrics(dark, dark, w, h))).toBe("too_dark");

    const bright = makeCheckerLuma(w, h, 240, 250);
    expect(evaluateCaptureReadiness(computeFrameMetrics(bright, bright, w, h))).toBe("too_bright");

    const sharpA = makeCheckerLuma(w, h, 80, 180);
    const sharpB = makeCheckerLuma(w, h, 180, 80);
    expect(evaluateCaptureReadiness(computeFrameMetrics(sharpA, sharpB, w, h))).toBe("moving");

    const flat = makeCheckerLuma(w, h, 128, 128);
    expect(evaluateCaptureReadiness(computeFrameMetrics(flat, flat, w, h))).toBe("blurry");

    const steady = computeFrameMetrics(sharpA, sharpA, w, h);
    expect(steady.motionDiff).toBe(0);
    expect(steady.sharpness).toBeGreaterThan(100);
    expect(evaluateCaptureReadiness(steady)).toBe("steady");
  });

  it("returns helpful guidance copy for key states", () => {
    expect(getAutoCaptureMessage("too_dark")).toMatch(/too dark/i);
    expect(getAutoCaptureMessage("blurry")).toMatch(/focus/i);
    expect(getAutoCaptureMessage("not_recognized")).toMatch(/not auto-recognized/i);
    expect(getAutoCaptureMessage("recognized")).toMatch(/recognized/i);
  });
});
