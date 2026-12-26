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
 * Converts a cropped grayscale band into high-contrast dark-text-on-light-background PNG
 * without introducing synthetic border edges or sharpening ringing artifacts.
 */
async function binarizeBandForOcr(bandBuffer: Buffer, targetWidth: number): Promise<Buffer> {
  const gray = await sharp(bandBuffer)
    .resize({ width: targetWidth })
    .grayscale()
    .toBuffer();

  const stats = await sharp(gray).stats();
  const meanLuma = stats.channels[0]?.mean ?? 200;
  // Dark-background cards (e.g., black MTG frames) invert so Tesseract always sees dark ink on white.
  // Materialize the negate buffer first because sharp reorders negate() after threshold() in one pipeline.
  const isDark = meanLuma < 120;
  const orientedBuf = isDark
    ? await sharp(gray).negate({ alpha: false }).toBuffer()
    : gray;
  const effectiveMean = isDark ? 255 - meanLuma : meanLuma;
  const threshold = Math.round(Math.max(96, Math.min(185, effectiveMean - 35)));
  return sharp(orientedBuf).threshold(threshold).png().toBuffer();
}

/**
 * Normalizes, grayscales, and extracts title (soft grayscale for real artwork/tilt resilience)
 * and collector-number (auto-polarity binarized for crisp digits) zones for Tesseract OCR.
 */
export async function preprocessCardImageForOcr(
  inputBuffer: Buffer
): Promise<PreprocessedOcrZones> {
  const rotated = await sharp(inputBuffer).rotate().toBuffer();
  const meta = await sharp(rotated).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  // Keep full frame as soft grayscale (no hard threshold) so mixed-brightness artwork & slabs survive
  const fullBuf = await sharp(rotated)
    .resize({ width: Math.min(Math.max(width, 1000), 1400) })
    .grayscale()
    .normalise()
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
  const titleLeft = Math.round(width * 0.04);
  const titleWidth = Math.max(20, Math.round(width * 0.92));
  const titleTop = Math.round(height * 0.03);
  const titleHeight = Math.max(20, Math.round(height * 0.16));
  const numberHeight = Math.max(20, Math.round(height * 0.2));
  const numberTop = Math.max(0, height - numberHeight);

  const [rawTitle, rawNumber] = await Promise.all([
    sharp(rotated)
      .extract({ left: titleLeft, top: titleTop, width: titleWidth, height: titleHeight })
      .toBuffer(),
    sharp(rotated)
      .extract({ left: 0, top: numberTop, width, height: numberHeight })
      .toBuffer(),
  ]);

  const [titleBuf, numberBuf] = await Promise.all([
    sharp(rawTitle)
      .resize({ width: Math.min(titleWidth * 2, 1800) })
      .grayscale()
      .normalise()
      .png()
      .toBuffer(),
    binarizeBandForOcr(rawNumber, Math.min(width * 2, 1800)),
  ]);

  return {
    fullNormalized: toPngDataUrl(fullBuf),
    titleZone: toPngDataUrl(titleBuf),
    numberZone: toPngDataUrl(numberBuf),
  };
}
