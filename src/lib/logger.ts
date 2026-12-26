import fs from "node:fs";
import path from "node:path";

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const MAX_LOG_BYTES = 5 * 1024 * 1024; // 5 MB before rotating to .1

function getMinLevel(): LogLevel {
  const env = process.env.WAXLY_LOG_LEVEL?.toLowerCase();
  if (env === "debug" || env === "info" || env === "warn" || env === "error") {
    return env;
  }
  return "error";
}

function serializeMeta(meta: unknown): unknown {
  if (meta instanceof Error) {
    return {
      name: meta.name,
      message: meta.message,
      ...(meta.stack ? { stack: meta.stack } : {}),
    };
  }
  return meta;
}

function safeStringify(record: Record<string, unknown>): string {
  try {
    return JSON.stringify(record);
  } catch {
    return JSON.stringify({
      ts: record.ts,
      level: record.level,
      scope: record.scope,
      message: record.message,
      meta: "[unserializable]",
    });
  }
}

function appendToLogFile(entry: string) {
  if (typeof window !== "undefined") return;
  try {
    const logPath = process.env.WAXLY_LOG_PATH || path.join(process.cwd(), "data", "waxly.log");
    const dir = path.dirname(logPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    // Simple single-backup rotation prevents unbounded disk growth.
    if (
      fs.existsSync(/*turbopackIgnore: true*/ logPath) &&
      fs.statSync(/*turbopackIgnore: true*/ logPath).size >= MAX_LOG_BYTES
    ) {
      fs.renameSync(/*turbopackIgnore: true*/ logPath, /*turbopackIgnore: true*/ `${logPath}.1`);
    }
    fs.appendFileSync(/*turbopackIgnore: true*/ logPath, `${entry}\n`, "utf8");
  } catch {
    // Never throw from logger
  }
}

function log(level: LogLevel, scope: string, message: string, meta?: unknown) {
  if (LEVEL_RANK[level] < LEVEL_RANK[getMinLevel()]) {
    return;
  }

  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    scope,
    message,
    ...(meta !== undefined ? { meta: serializeMeta(meta) } : {}),
  };

  const line = safeStringify(record);
  appendToLogFile(line);

  if (level === "error") {
    console.error(`[${scope}] ${message}`, meta ?? "");
  } else if (level === "warn") {
    console.warn(`[${scope}] ${message}`, meta ?? "");
  } else {
    console.info(`[${scope}] ${message}`, meta ?? "");
  }
}

export const logger = {
  debug: (scope: string, message: string, meta?: unknown) => log("debug", scope, message, meta),
  info: (scope: string, message: string, meta?: unknown) => log("info", scope, message, meta),
  warn: (scope: string, message: string, meta?: unknown) => log("warn", scope, message, meta),
  error: (scope: string, message: string, meta?: unknown) => log("error", scope, message, meta),
};
