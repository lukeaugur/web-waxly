import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { decodeImageDataUrl, preprocessCardImageForOcr } from "../ocrPreprocess";

describe("ocrPreprocess", () => {
  it("decodes data URLs and generates normalized title, number, and full zones", async () => {
    const rawPng = await sharp({
      create: {
        width: 200,
        height: 300,
        channels: 3,
        background: { r: 120, g: 140, b: 160 },
      },
    })
      .png()
      .toBuffer();

    const dataUrl = `data:image/png;base64,${rawPng.toString("base64")}`;
    const decoded = decodeImageDataUrl(dataUrl);
    expect(decoded.byteLength).toBe(rawPng.byteLength);

    const zones = await preprocessCardImageForOcr(decoded);
    expect(zones.fullNormalized.startsWith("data:image/png;base64,")).toBe(true);
    expect(zones.titleZone.startsWith("data:image/png;base64,")).toBe(true);
    expect(zones.numberZone.startsWith("data:image/png;base64,")).toBe(true);

    const titleMeta = await sharp(decodeImageDataUrl(zones.titleZone)).metadata();
    expect(titleMeta.width).toBe(400); // 2x upscale of 92% inset width (184px) + 32px quiet border
  });
});
