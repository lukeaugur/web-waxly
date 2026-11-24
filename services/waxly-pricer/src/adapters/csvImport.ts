import crypto from "node:crypto";
import type Database from "better-sqlite3";
import type { PricerSaleRecord } from "../types.js";
import { parseCardQuery } from "../queryParser.js";

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parsePriceToCents(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[$,\s]/g, "");
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

/**
 * Indexes a CSV price sheet (e.g., SportsCardsPro / PriceCharting / custom export)
 * into `csv_price_index` for instant offline comps.
 */
export function importPriceCsv(
  db: Database.Database,
  csvText: string,
  sourceFile = "upload.csv"
): { imported: number } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { imported: 0 };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const titleIdx = headers.findIndex((h) =>
    ["title", "name", "product-name", "card", "card name"].includes(h)
  );
  const centsIdx = headers.findIndex((h) => ["price_cents", "cents"].includes(h));
  const priceIdx = headers.findIndex((h) =>
    ["price", "loose-price", "market", "market_price", "usd"].includes(h)
  );
  const setIdx = headers.findIndex((h) => ["set", "set_name", "console-name"].includes(h));
  const numIdx = headers.findIndex((h) => ["number", "card_number", "#"].includes(h));
  const platformIdx = headers.findIndex((h) => ["platform", "source"].includes(h));
  const gradeIdx = headers.findIndex((h) => ["grade", "condition"].includes(h));

  if (titleIdx === -1 || (centsIdx === -1 && priceIdx === -1)) {
    throw new Error("CSV must include a title/name column and a price or price_cents column");
  }

  const now = Date.now();
  const insert = db.prepare(`
    INSERT OR REPLACE INTO csv_price_index
      (id, normalized_name, title, price_cents, platform, grade, source_file, updated_at)
    VALUES
      (@id, @normalized_name, @title, @price_cents, @platform, @grade, @source_file, @updated_at)
  `);

  let imported = 0;
  const runTx = db.transaction(() => {
    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i]);
      const baseName = cols[titleIdx] ?? "";
      if (!baseName) continue;

      const priceCents =
        centsIdx >= 0 && cols[centsIdx]
          ? Math.round(Number(cols[centsIdx]) || 0)
          : parsePriceToCents(cols[priceIdx]);
      if (priceCents <= 0) continue;

      const setPart = setIdx >= 0 ? cols[setIdx] : "";
      const numPart = numIdx >= 0 && cols[numIdx] ? `#${cols[numIdx].replace(/^#/, "")}` : "";
      const fullTitle = [setPart, baseName, numPart].filter(Boolean).join(" ");
      const normalized = fullTitle.toLowerCase().replace(/\s+/g, " ");

      insert.run({
        id: crypto.createHash("sha1").update(`${sourceFile}:${normalized}`).digest("hex"),
        normalized_name: normalized,
        title: fullTitle,
        price_cents: priceCents,
        platform: (platformIdx >= 0 && cols[platformIdx]) || "csv",
        grade: gradeIdx >= 0 && cols[gradeIdx] ? cols[gradeIdx] : null,
        source_file: sourceFile,
        updated_at: now,
      });
      imported += 1;
    }
  });

  runTx();
  return { imported };
}

/** Searches local `csv_price_index` rows matching all query tokens. */
export function queryCsvPriceIndex(
  db: Database.Database,
  query: string,
  platform: string,
  limit: number
): PricerSaleRecord[] {
  const parsed = parseCardQuery(query);
  if (parsed.tokens.length === 0) return [];

  const rows = db
    .prepare(
      `SELECT id, title, price_cents, platform, grade, updated_at
       FROM csv_price_index
       WHERE normalized_name LIKE ?
       ORDER BY updated_at DESC
       LIMIT 200`
    )
    .all(`%${parsed.tokens[0]}%`) as Array<{
    id: string;
    title: string;
    price_cents: number;
    platform: string;
    grade: string | null;
    updated_at: number;
  }>;

  const matched = rows.filter((row) => {
    const lower = row.title.toLowerCase();
    const tokensOk = parsed.tokens.every((t) => lower.includes(t));
    const platformOk = platform === "all" || row.platform.toLowerCase() === platform.toLowerCase();
    return tokensOk && platformOk;
  });

  return matched.slice(0, limit).map((r) => ({
    id: r.id,
    title: r.title,
    price_cents: r.price_cents,
    currency: "USD",
    sold_at: new Date(r.updated_at).toISOString(),
    platform: r.platform,
    grade: r.grade,
    listing_url: null,
  }));
}
