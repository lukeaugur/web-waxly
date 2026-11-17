import fs from "node:fs";
import path from "node:path";

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function getMinLevel(): LogLevel {
  const env = process.env.WAXLY_LOG_LEVEL?.toLowerCase();
  if (env === "debug" || env === "info" || env === "warn" || env === "error") {
    return env;
  }
  return "error";
}

function appendToLogFile(entry: string) {
  if (typeof window !== "undefined") return;
  try {
    const logPath =
      process.env.WAXLY_LOG_PATH || path.join(process.cwd(), "data", "waxly.log");
    const dir = path.dirname(logPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.appendFileSync(logPath, `${entry}\n`, "utf8");
  } catch {
    // Never throw from logger
  }
}

function log(level: LogLevel, scope: string, message: string, meta?: unknown) {
  if (LEVEL_RANK[level] < LEVEL_RANK[getMinLevel()]) {
    return;
  }

  const record = {
    ts: new Date().toISOString(),
    level,
    scope,
    message,
    ...(meta !== undefined ? { meta } : {}),
  };

  const line = JSON.stringify(record);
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
