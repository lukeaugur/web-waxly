import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  findCardPhotoFile,
  hasValidImageMagicBytes,
  removeCardPhotoFiles,
  sanitizeCardId,
  writeCardPhotoFile,
} from "../photos";

describe("Card photo helpers", () => {
  it("sanitizes card IDs and validates JPEG/PNG/WebP magic bytes", () => {
    expect(sanitizeCardId("../etc/passwd")).toBe("etcpasswd");
    expect(hasValidImageMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]), "jpg")).toBe(true);
    expect(hasValidImageMagicBytes(Buffer.from("not-a-jpeg-file"), "jpg")).toBe(false);
    expect(hasValidImageMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), "png")).toBe(true);
    expect(hasValidImageMagicBytes(Buffer.from("RIFF1234WEBP"), "webp")).toBe(true);
  });

  it("writes, finds, and removes card photo files cleanly", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "waxly-photo-test-"));
    try {
      writeCardPhotoFile("card-1", "jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0]), tmpDir);
      expect(findCardPhotoFile("card-1", tmpDir)?.ext).toBe("jpg");

      // Replacing with another extension removes the previous one atomically
      writeCardPhotoFile("card-1", "png", Buffer.from([0x89, 0x50, 0x4e, 0x47]), tmpDir);
      expect(findCardPhotoFile("card-1", tmpDir)?.ext).toBe("png");
      expect(fs.readdirSync(tmpDir)).toEqual(["card-1.png"]);

      removeCardPhotoFiles("card-1", tmpDir);
      expect(findCardPhotoFile("card-1", tmpDir)).toBeNull();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("rejects invalid, prototype, and path-traversal photo extensions", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "waxly-photo-ext-"));
    try {
      expect(() =>
        writeCardPhotoFile("card-1", "../sh", Buffer.from("bad"), tmpDir)
      ).toThrow("Unsupported photo extension");
      expect(() =>
        writeCardPhotoFile("card-1", "svg", Buffer.from("<svg/>"), tmpDir)
      ).toThrow("Unsupported photo extension");
      expect(() =>
        writeCardPhotoFile("card-1", "__proto__", Buffer.from("bad"), tmpDir)
      ).toThrow("Unsupported photo extension");
      expect(fs.readdirSync(tmpDir)).toEqual([]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
