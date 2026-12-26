import fs from "node:fs";
import path from "node:path";

export const PHOTO_UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export const PHOTO_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const PHOTO_EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function sanitizeCardId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "");
}

function assertAllowedExtension(ext: string): string {
  const normalized = ext.trim().toLowerCase();
  // Own-property check prevents prototype keys and arbitrary extensions/path traversal.
  if (!Object.hasOwn(PHOTO_EXT_TO_MIME, normalized)) {
    throw new Error(`Unsupported photo extension: ${normalized}`);
  }
  return normalized;
}

/**
 * Verifies file magic bytes match the declared image extension so spoofed MIME
 * headers are rejected.
 */
export function hasValidImageMagicBytes(bytes: Buffer, ext: string): boolean {
  if (bytes.length < 12) return false;
  if (ext === "jpg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (ext === "png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (ext === "webp") {
    return (
      bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function findCardPhotoFile(
  cardId: string,
  uploadDir: string = PHOTO_UPLOAD_DIR
): { filePath: string; ext: string } | null {
  const safeId = sanitizeCardId(cardId);
  if (!safeId || !fs.existsSync(/*turbopackIgnore: true*/ uploadDir)) return null;
  for (const ext of Object.keys(PHOTO_EXT_TO_MIME)) {
    const candidate = path.join(/*turbopackIgnore: true*/ uploadDir, `${safeId}.${ext}`);
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return { filePath: candidate, ext };
    }
  }
  return null;
}

export function removeCardPhotoFiles(
  cardId: string,
  uploadDir: string = PHOTO_UPLOAD_DIR
): void {
  const safeId = sanitizeCardId(cardId);
  if (!safeId || !fs.existsSync(/*turbopackIgnore: true*/ uploadDir)) return;
  for (const ext of Object.keys(PHOTO_EXT_TO_MIME)) {
    const candidate = path.join(/*turbopackIgnore: true*/ uploadDir, `${safeId}.${ext}`);
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      fs.unlinkSync(/*turbopackIgnore: true*/ candidate);
    }
  }
}

export function writeCardPhotoFile(
  cardId: string,
  ext: string,
  bytes: Buffer,
  uploadDir: string = PHOTO_UPLOAD_DIR
): string {
  const safeId = sanitizeCardId(cardId);
  if (!safeId) {
    throw new Error("Invalid card id");
  }
  const safeExt = assertAllowedExtension(ext);
  if (!fs.existsSync(/*turbopackIgnore: true*/ uploadDir)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ uploadDir, { recursive: true });
  }

  // Write to temp file and rename atomically before removing old extensions so a failed write preserves prior art.
  const targetPath = path.join(/*turbopackIgnore: true*/ uploadDir, `${safeId}.${safeExt}`);
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tempPath, bytes);
  try {
    fs.renameSync(/*turbopackIgnore: true*/ tempPath, /*turbopackIgnore: true*/ targetPath);
  } catch (err) {
    fs.rmSync(/*turbopackIgnore: true*/ tempPath, { force: true });
    throw err;
  }

  for (const otherExt of Object.keys(PHOTO_EXT_TO_MIME)) {
    if (otherExt === safeExt) continue;
    const oldPath = path.join(/*turbopackIgnore: true*/ uploadDir, `${safeId}.${otherExt}`);
    if (fs.existsSync(/*turbopackIgnore: true*/ oldPath)) {
      fs.unlinkSync(/*turbopackIgnore: true*/ oldPath);
    }
  }
  return targetPath;
}
