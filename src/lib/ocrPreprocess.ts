import sharp from "sharp";

export interface PreprocessedOcrZones {
  fullNormalized: string;
  titleZone: string;
  numberZone: string;
}

export function decodeImageDataUrl(imageBase64: string): Buffer {
  const clean = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
  return Buffer.from(clean, "base64");
}

function toPngDataUrl(buf: Buffer): string {
  return `data:image/png;base64,${buf.toString("base64")}`;
}

/**
 * Normalizes, grayscales, sharpens, and extracts high-contrast title and collector-number
 * zones from a card image to improve local Tesseract OCR accuracy.
 */
export async function preprocessCardImageForOcr(
  inputBuffer: Buffer
): Promise<PreprocessedOcrZones> {
  const rotated = await sharp(inputBuffer).rotate().toBuffer();
  const meta = await sharp(rotated).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  const fullBuf = await sharp(rotated)
    .grayscale()
    .normalize()
    .sharpen()
    .png()
    .toBuffer();

  if (width < 40 || height < 40) {
    const fullUrl = toPngDataUrl(fullBuf);
    return {
      fullNormalized: fullUrl,
      titleZone: fullUrl,
      numberZone: fullUrl,
    };
  }

  // Focus titleZone on the upper title band (inset from holo/outer borders)
  const titleLeft = Math.round(width * 0.05);
  const titleWidth = Math.max(20, Math.round(width * 0.9));
  const titleTop = Math.round(height * 0.03);
  const titleHeight = Math.max(20, Math.round(height * 0.16));
  const numberHeight = Math.max(20, Math.round(height * 0.22));
  const numberTop = Math.max(0, height - numberHeight);

  const [titleBuf, numberBuf] = await Promise.all([
    sharp(rotated)
      .extract({ left: titleLeft, top: titleTop, width: titleWidth, height: titleHeight })
      .resize({ width: Math.min(titleWidth * 2, 2000) })
      .grayscale()
      .normalize()
      .sharpen()
      .png()
      .toBuffer(),
    sharp(rotated)
      .extract({ left: 0, top: numberTop, width, height: numberHeight })
      .resize({ width: Math.min(width * 2, 2000) })
      .grayscale()
      .normalize()
      .sharpen()
      .png()
      .toBuffer(),
  ]);

  return {
    fullNormalized: toPngDataUrl(fullBuf),
    titleZone: toPngDataUrl(titleBuf),
    numberZone: toPngDataUrl(numberBuf),
  };
}
