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
});
