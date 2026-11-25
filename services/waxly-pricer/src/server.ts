import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type Database from "better-sqlite3";
import { z } from "zod";
import { importPriceCsv } from "./adapters/csvImport.js";
import { testEbayConnection } from "./adapters/ebay.js";
import {
  fetchSetChecklistFromUrl,
  searchSetsFromSportsCardsPro,
} from "./adapters/webChecklists.js";
import { openPricerDb } from "./db.js";
import { lookupMarketSales } from "./pricer.js";
import { parseCardQuery } from "./queryParser.js";

const PORT = Number.parseInt(process.env.PRICER_PORT ?? "4000", 10);
const DB_PATH = process.env.PRICER_DB_PATH ?? path.join(process.cwd(), "data", "pricer.db");

// Load untracked .env.local only in non-production local runs so sandbox/test keys never bake into prod
if (process.env.NODE_ENV !== "production") {
  const localEnvPath = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(localEnvPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(localEnvPath);
  }
}
const IMPORTS_DIR =
  process.env.PRICER_IMPORTS_DIR ?? path.join(path.dirname(DB_PATH), "imports");
const CACHE_TTL_MS = Number.parseInt(process.env.PRICER_CACHE_TTL_MS ?? String(12 * 3600 * 1000), 10);

const csvUploadSchema = z.object({
  filename: z.string().trim().min(1).max(120).optional().default("upload.csv"),
  csv: z.string().min(1),
});

const checklistUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((u) => /^https?:\/\//i.test(u), "Only http(s) URLs are supported");

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(json),
  });
  res.end(json);
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/** Creates the HTTP server for waxly-pricer backed by the given SQLite handle. */
export function createPricerServer(db: Database.Database): http.Server {
  return http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

    if (req.method === "GET" && reqUrl.pathname === "/health") {
      const cacheCount = (
        db.prepare("SELECT count(*) as c FROM comp_cache").get() as { c: number }
      ).c;
      const csvCount = (
        db.prepare("SELECT count(*) as c FROM csv_price_index").get() as { c: number }
      ).c;
      const checklistCount = (
        db.prepare("SELECT count(*) as c FROM checklist_cache").get() as { c: number }
      ).c;
      const observationsCount = (
        db.prepare("SELECT count(*) as c FROM price_observations").get() as { c: number }
      ).c;
      return sendJson(res, 200, {
        ok: true,
        service: "waxly-pricer",
        cachedQueries: cacheCount,
        csvIndexedCards: csvCount,
        cachedChecklists: checklistCount,
        observationsCount,
        ebayConfigured: Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET),
      });
    }

    if (req.method === "GET" && reqUrl.pathname === "/v1/market/sales") {
      const q = reqUrl.searchParams.get("q")?.trim() ?? "";
      if (!q) {
        return sendJson(res, 400, { error: "Query parameter 'q' is required" });
      }
      const platform = reqUrl.searchParams.get("platform") ?? "all";
      const limit = Number.parseInt(reqUrl.searchParams.get("limit") ?? "15", 10);

      const result = await lookupMarketSales(
        db,
        {
          query: q,
          platform,
          limit: Number.isFinite(limit) ? limit : 15,
        },
        {
          cacheTtlMs: CACHE_TTL_MS,
          ebayClientId: process.env.EBAY_CLIENT_ID,
          ebayClientSecret: process.env.EBAY_CLIENT_SECRET,
          ebayCategoryIds: process.env.EBAY_CATEGORY_IDS,
          ebayInsightsEnabled: process.env.EBAY_INSIGHTS_ENABLED === "true",
          ebaySandbox:
            process.env.EBAY_SANDBOX === "true"
              ? true
              : process.env.EBAY_SANDBOX === "false"
                ? false
                : undefined,
        }
      );

      return sendJson(res, 200, result);
    }

    if (req.method === "GET" && reqUrl.pathname === "/v1/ebay/test") {
      const clientId = process.env.EBAY_CLIENT_ID;
      const clientSecret = process.env.EBAY_CLIENT_SECRET;
      if (!clientId || !clientSecret) {
        return sendJson(res, 400, {
          ok: false,
          error: "EBAY_CLIENT_ID and EBAY_CLIENT_SECRET are not configured.",
        });
      }
      const q = reqUrl.searchParams.get("q")?.trim() || undefined;
      const sandbox =
        process.env.EBAY_SANDBOX === "true"
          ? true
          : process.env.EBAY_SANDBOX === "false"
            ? false
            : undefined;
      const result = await testEbayConnection({ clientId, clientSecret, sandbox, query: q });
      return sendJson(res, 200, result);
    }

    if (req.method === "GET" && reqUrl.pathname === "/v1/market/history") {
      const q = reqUrl.searchParams.get("q")?.trim() ?? "";
      if (!q) {
        return sendJson(res, 400, { error: "Query parameter 'q' is required" });
      }
      const limit = Number.parseInt(reqUrl.searchParams.get("limit") ?? "50", 10);
      const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 200) : 50;
      const normalized = parseCardQuery(q).normalized;
      const observations = db
        .prepare(
          `SELECT id, title, price_cents, platform, grade, source, observed_at
           FROM price_observations
           WHERE query_normalized = ?
           ORDER BY observed_at DESC
           LIMIT ?`
        )
        .all(normalized, safeLimit);
      return sendJson(res, 200, { query: q, observations });
    }

    if (req.method === "GET" && reqUrl.pathname === "/v1/catalog/sets") {
      const q = reqUrl.searchParams.get("q")?.trim() ?? "";
      if (!q) {
        return sendJson(res, 400, { error: "Query parameter 'q' is required" });
      }
      const limit = Number.parseInt(reqUrl.searchParams.get("limit") ?? "15", 10);
      const sets = await searchSetsFromSportsCardsPro(
        q,
        Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 30) : 15
      );
      return sendJson(res, 200, { sets });
    }

    if (req.method === "GET" && reqUrl.pathname === "/v1/catalog/checklist") {
      const rawUrl = reqUrl.searchParams.get("url") ?? "";
      const parsedUrl = checklistUrlSchema.safeParse(rawUrl);
      if (!parsedUrl.success) {
        return sendJson(res, 400, { error: "Valid http(s) 'url' query parameter is required" });
      }
      const checklist = await fetchSetChecklistFromUrl(db, parsedUrl.data);
      return sendJson(res, 200, checklist);
    }

    if (req.method === "POST" && reqUrl.pathname === "/v1/imports/csv") {
      const body = await readJsonBody(req);
      const parsed = csvUploadSchema.safeParse(body);
      if (!parsed.success) {
        return sendJson(res, 400, { error: "Invalid CSV upload payload" });
      }
      const result = importPriceCsv(db, parsed.data.csv, parsed.data.filename);
      return sendJson(res, 201, { ok: true, ...result });
    }

    if (req.method === "DELETE" && reqUrl.pathname === "/v1/cache") {
      db.prepare("DELETE FROM comp_cache").run();
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    return sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Internal server error",
    });
  }
  });
}

if (!process.env.VITEST) {
  const db = openPricerDb(DB_PATH);

  // Auto-ingest any CSV files placed in PRICER_IMPORTS_DIR on startup
  if (fs.existsSync(IMPORTS_DIR)) {
    for (const file of fs.readdirSync(IMPORTS_DIR)) {
      if (!file.toLowerCase().endsWith(".csv")) continue;
      try {
        const content = fs.readFileSync(path.join(IMPORTS_DIR, file), "utf8");
        importPriceCsv(db, content, file);
      } catch {
        // Ignore malformed import file on startup
      }
    }
  }

  const server = createPricerServer(db);
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`waxly-pricer listening on http://0.0.0.0:${PORT}`);
  });
}
