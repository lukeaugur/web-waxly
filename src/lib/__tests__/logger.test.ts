// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "../logger";

describe("app logger", () => {
  const tempFiles: string[] = [];

  afterEach(() => {
    delete process.env.WAXLY_LOG_PATH;
    delete process.env.WAXLY_LOG_LEVEL;
    vi.restoreAllMocks();
    while (tempFiles.length > 0) {
      const f = tempFiles.pop();
      if (f && fs.existsSync(f)) fs.unlinkSync(f);
    }
  });

  it("suppresses info and warn logs by default and writes errors to log file", () => {
    const logFile = path.join(os.tmpdir(), `waxly-test-${Date.now()}.log`);
    tempFiles.push(logFile);
    process.env.WAXLY_LOG_PATH = logFile;

    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    logger.info("test", "should be suppressed");
    logger.warn("test", "should also be suppressed");
    logger.error("scanner", "boom", { code: 500 });

    expect(infoSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errSpy).toHaveBeenCalledTimes(1);

    const content = fs.readFileSync(logFile, "utf8").trim();
    const parsed = JSON.parse(content) as { level: string; scope: string; message: string };
    expect(parsed.level).toBe("error");
    expect(parsed.scope).toBe("scanner");
    expect(parsed.message).toBe("boom");
  });

  it("serializes Error instances, survives circular metadata, and rotates at 5 MB", () => {
    const logFile = path.join(os.tmpdir(), `waxly-rotate-${Date.now()}.log`);
    const backupFile = `${logFile}.1`;
    tempFiles.push(logFile, backupFile);
    process.env.WAXLY_LOG_PATH = logFile;
    vi.spyOn(console, "error").mockImplementation(() => {});

    logger.error("db", "query failed", new Error("SQLITE_BUSY"));
    const firstLine = JSON.parse(fs.readFileSync(logFile, "utf8").trim()) as {
      meta: { name: string; message: string };
    };
    expect(firstLine.meta.name).toBe("Error");
    expect(firstLine.meta.message).toBe("SQLITE_BUSY");

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => logger.error("loop", "circular meta", circular)).not.toThrow();
    const lines = fs.readFileSync(logFile, "utf8").trim().split("\n");
    const secondLine = JSON.parse(lines[1]) as { meta: string };
    expect(secondLine.meta).toBe("[unserializable]");

    // Simulate a log file reaching the 5 MB rotation threshold
    fs.writeFileSync(logFile, "x".repeat(5 * 1024 * 1024));
    logger.error("rotate", "after rotation");
    expect(fs.existsSync(backupFile)).toBe(true);
    const rotated = JSON.parse(fs.readFileSync(logFile, "utf8").trim()) as { scope: string };
    expect(rotated.scope).toBe("rotate");
  });
});
