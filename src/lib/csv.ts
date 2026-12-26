import { safeJsonParse } from "@/lib/format";
import { parseDollarsToCents } from "./portfolio";
import {
  CARD_STATUSES,
  CATEGORIES,
  categorySlugSchema,
  CONDITIONS,
  createCardSchema,
  type CardCategory,
  type CardCondition,
  type CardStatus,
  type CreateCardInput,
} from "./validation";

export type CsvFieldKey =
  | "category"
  | "name"
  | "set_name"
  | "card_number"
  | "year"
  | "condition"
  | "status"
  | "quantity"
  | "cost_basis"
  | "market_value"
  | "collection"
  | "player"
  | "team"
  | "parallel"
  | "is_rookie"
  | "finish"
  | "grade_company"
  | "grade_value"
  | "notes";

export interface CsvFieldDefinition {
  key: CsvFieldKey;
  label: string;
  required?: boolean;
  aliases: readonly string[];
}

export const CSV_FIELDS: readonly CsvFieldDefinition[] = [
  { key: "category", label: "Category", required: true, aliases: ["category", "game", "sport", "tcg"] },
  { key: "name", label: "Card Name", required: true, aliases: ["name", "card_name", "card_title", "card", "title"] },
  { key: "set_name", label: "Set Name", aliases: ["set_name", "set", "edition", "expansion", "series"] },
  { key: "card_number", label: "Card Number", aliases: ["card_number", "number", "card_no", "#", "collector_number"] },
  { key: "year", label: "Year", aliases: ["year", "release_year"] },
  { key: "condition", label: "Condition", aliases: ["condition", "cond"] },
  { key: "status", label: "Status", aliases: ["status", "inventory_status"] },
  { key: "quantity", label: "Quantity", aliases: ["quantity", "qty", "count", "copies"] },
  { key: "cost_basis", label: "Cost Basis ($)", aliases: ["cost_basis", "cost", "purchase_price", "paid", "buy_price"] },
  { key: "market_value", label: "Market Value ($)", aliases: ["market_value", "market_price", "value", "price", "current_price"] },
  { key: "collection", label: "Binder / Vault", aliases: ["collection", "binder", "vault", "folder", "location"] },
  { key: "player", label: "Player", aliases: ["player", "athlete"] },
  { key: "team", label: "Team", aliases: ["team", "club"] },
  { key: "parallel", label: "Parallel / Variant", aliases: ["parallel", "variant", "insert"] },
  { key: "is_rookie", label: "Rookie (true/false)", aliases: ["is_rookie", "rookie", "rc"] },
  { key: "finish", label: "Finish (nonfoil/foil/etched)", aliases: ["finish", "foil", "printing"] },
  { key: "grade_company", label: "Grading Company", aliases: ["grade_company", "grader", "grading_company"] },
  { key: "grade_value", label: "Grade Value", aliases: ["grade_value", "grade"] },
  { key: "notes", label: "Notes", aliases: ["notes", "note", "comments"] },
];

export interface CsvExportColumn {
  key: CsvFieldKey;
  header: string;
}

export interface CsvPreview {
  headers: string[];
  sampleValues: Record<string, string>;
}

/**
 * Extracts raw column headers and a sample value per column from the first data row.
 */
function splitCsvRecords(csvText: string): string[] {
  const normalized = csvText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const records: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        current += '""';
        i++;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
      continue;
    }
    if (ch === "\n" && !inQuotes) {
      if (current.trim().length > 0) {
        records.push(current.trimEnd());
      }
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim().length > 0) {
    records.push(current.trimEnd());
  }
  return records;
}

export function inspectCsvPreview(csvText: string): CsvPreview {
  const lines = splitCsvRecords(csvText);

  if (lines.length === 0) return { headers: [], sampleValues: {} };
  const headers = splitCsvLine(lines[0]).filter((h) => h.length > 0);
  const firstRow = lines.length > 1 ? splitCsvLine(lines[1]) : [];
  const sampleValues: Record<string, string> = {};
  headers.forEach((h, idx) => {
    sampleValues[h] = firstRow[idx] ?? "";
  });
  return { headers, sampleValues };
}

/**
 * Auto-suggests Waxly field mappings for arbitrary CSV headers using common aliases.
 */
export function suggestCsvColumnMappings(
  headers: readonly string[]
): Record<string, CsvFieldKey | ""> {
  const result: Record<string, CsvFieldKey | ""> = {};
  const usedTargets = new Set<CsvFieldKey>();

  for (const rawHeader of headers) {
    const normalized = rawHeader.trim().toLowerCase().replace(/[\s-]+/g, "_");
    let matched: CsvFieldKey | "" = "";
    for (const field of CSV_FIELDS) {
      if (usedTargets.has(field.key)) continue;
      if (field.key === normalized || field.aliases.includes(normalized)) {
        matched = field.key;
        usedTargets.add(field.key);
        break;
      }
    }
    result[rawHeader] = matched;
  }

  return result;
}

export interface ParsedCsvRow {
  line: number;
  collectionName?: string;
  card: CreateCardInput;
}

export interface CsvParseError {
  line: number;
  message: string;
}

export interface CsvParseResult {
  rows: ParsedCsvRow[];
  errors: CsvParseError[];
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export interface CsvColumnMappingPair {
  sourceHeader: string;
  targetField: CsvFieldKey | "";
}

function normalizeCategory(raw: string): CardCategory {
  const val = raw.trim().toLowerCase();
  if (val === "magic" || val === "magic: the gathering" || val === "magic the gathering") {
    return "mtg";
  }
  if (val === "pokémon" || val === "pkmn" || val === "pokemon tcg" || val === "pokémon tcg") {
    return "pokemon";
  }
  if (val === "mlb") return "baseball";
  if (val === "nba") return "basketball";
  if (val === "nfl") return "football";
  if (val === "nhl") return "hockey";
  if (val === "f1" || val === "racing") return "f1_racing";
  if (val === "ufc" || val === "mma" || val === "wrestling") return "combat_sports";
  if ((CATEGORIES as readonly string[]).includes(val)) {
    return val as CardCategory;
  }
  const slugParsed = categorySlugSchema.safeParse(val);
  if (slugParsed.success) {
    return slugParsed.data as CardCategory;
  }
  throw new Error(`Unsupported category "${raw}"`);
}

function normalizeStatus(raw: string | undefined): CardStatus {
  if (!raw || raw.trim() === "") return "vaulted";
  const val = raw.trim().toLowerCase().replace(/\s+/g, "_");
  if (val === "in_deck") {
    return "vaulted";
  }
  if ((CARD_STATUSES as readonly string[]).includes(val)) {
    return val as CardStatus;
  }
  throw new Error(`Unsupported status "${raw}"`);
}

function normalizeCondition(raw: string | undefined): CardCondition {
  if (!raw || raw.trim() === "") return "NM";
  const val = raw.trim().toUpperCase().replace(/[_-]+/g, " ");
  if ((CONDITIONS as readonly string[]).includes(val)) {
    return val as CardCondition;
  }
  if (val === "MINT" || val === "M" || val === "NEAR MINT" || val === "NM/M" || val === "GEM MINT") {
    return "NM";
  }
  if (val === "LIGHTLY PLAYED" || val === "EXCELLENT" || val === "EX" || val === "SLIGHTLY PLAYED" || val === "SP") {
    return "LP";
  }
  if (val === "MODERATELY PLAYED" || val === "VERY GOOD" || val === "VG" || val === "PLAYED" || val === "PL") {
    return "MP";
  }
  if (val === "HEAVILY PLAYED" || val === "GOOD" || val === "G") {
    return "HP";
  }
  if (val === "DAMAGED" || val === "POOR" || val === "PR") {
    return "DMG";
  }
  if (/^(PSA|BGS|SGC|CGC|TAG)\b/.test(val)) {
    return "GRADED";
  }
  throw new Error(`Unsupported condition "${raw}"`);
}

function parseStrictQuantity(raw: string | undefined): number {
  if (!raw || raw.trim() === "") return 1;
  const num = Number(raw.trim());
  if (!Number.isInteger(num) || num < 1) {
    throw new Error(`Invalid quantity "${raw}"`);
  }
  return num;
}

function parseStrictYear(raw: string | undefined): number | null {
  if (!raw || raw.trim() === "") return null;
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    throw new Error(`Invalid year "${raw}"`);
  }
  const num = Number(trimmed);
  if (num < 1860 || num > 2100) {
    throw new Error(`Year "${raw}" out of range (1860-2100)`);
  }
  return num;
}

export function parseCardsCsv(
  csvText: string,
  columnMapping?: Record<string, string> | CsvColumnMappingPair[]
): CsvParseResult {
  const lines = splitCsvRecords(csvText);

  if (lines.length < 2) {
    return {
      rows: [],
      errors: [{ line: 1, message: "CSV must include a header row and at least one data row" }],
    };
  }

  const rawHeaders = splitCsvLine(lines[0]);
  const headerIndexByName = new Map<string, number>();
  rawHeaders.forEach((h, idx) => {
    headerIndexByName.set(h.trim(), idx);
    headerIndexByName.set(h.trim().toLowerCase(), idx);
  });

  // Build targetField -> sourceColumnIndex[] mapping
  const targetToIndices = new Map<string, number[]>();
  if (!columnMapping) {
    rawHeaders.forEach((h, idx) => {
      const key = h.trim().toLowerCase();
      if (!key) return;
      targetToIndices.set(key, [idx]);
    });
  } else if (Array.isArray(columnMapping)) {
    for (const pair of columnMapping) {
      const src = pair.sourceHeader.trim();
      const target = pair.targetField.trim();
      if (!src || !target) continue;
      const idx = headerIndexByName.get(src) ?? headerIndexByName.get(src.toLowerCase());
      if (idx === undefined) continue;
      const existing = targetToIndices.get(target);
      if (existing) existing.push(idx);
      else targetToIndices.set(target, [idx]);
    }
  } else {
    for (const [src, targetRaw] of Object.entries(columnMapping)) {
      const target = targetRaw.trim();
      if (!target) continue;
      const idx = headerIndexByName.get(src.trim()) ?? headerIndexByName.get(src.trim().toLowerCase());
      if (idx === undefined) continue;
      const existing = targetToIndices.get(target);
      if (existing) existing.push(idx);
      else targetToIndices.set(target, [idx]);
    }
  }

  const rows: ParsedCsvRow[] = [];
  const errors: CsvParseError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const lineNum = i + 1;
    try {
      const values = splitCsvLine(lines[i]);
      const record: Record<string, string> = {};
      for (const [target, indices] of targetToIndices.entries()) {
        for (const idx of indices) {
          const val = values[idx] ?? "";
          if (val !== "" || record[target] === undefined) {
            record[target] = val;
          }
        }
      }

      const category = normalizeCategory(record.category || "");
      const condition = normalizeCondition(record.condition);
      const status = normalizeStatus(record.status);
      const quantity = parseStrictQuantity(record.quantity);
      const year = parseStrictYear(record.year);

      const sharedVariantAttrs = {
        ...(record.parallel ? { parallel: record.parallel } : {}),
        ...(record.grade_company ? { gradeCompany: record.grade_company } : {}),
        ...(record.grade_value ? { gradeValue: record.grade_value } : {}),
      };

      const attributes =
        category === "mtg" || category === "pokemon"
          ? {
              ...(record.finish ? { finish: record.finish.toLowerCase() } : {}),
              ...sharedVariantAttrs,
            }
          : {
              ...(record.player ? { player: record.player } : {}),
              ...(record.team ? { team: record.team } : {}),
              ...(record.is_rookie
                ? { isRookie: ["true", "1", "yes", "y"].includes(record.is_rookie.toLowerCase()) }
                : {}),
              ...sharedVariantAttrs,
            };

      const parsed = createCardSchema.parse({
        category,
        name: record.name || "",
        setName: record.set_name || "",
        cardNumber: record.card_number || "",
        year,
        condition,
        status,
        quantity,
        costBasisCents: record.cost_basis ? parseDollarsToCents(record.cost_basis) : 0,
        marketValueCents: record.market_value ? parseDollarsToCents(record.market_value) : 0,
        attributes,
        notes: record.notes || "",
      });

      rows.push({
        line: lineNum,
        collectionName: record.collection || undefined,
        card: parsed,
      });
    } catch (err) {
      errors.push({
        line: lineNum,
        message: err instanceof Error ? err.message : "Invalid CSV row",
      });
    }
  }

  return { rows, errors };
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const PLAIN_NUMBER_RE = /^[+-]?\d+(?:\.\d+)?$/;

/** Escapes a single cell value according to RFC-4180 rules and neutralizes spreadsheet formulas. */
export function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  const raw = String(val);
  // Prefix formula-leading strings with "'" unless the value is a plain numeric literal (e.g. "-12.50").
  const safe =
    typeof val === "string" && FORMULA_PREFIX_RE.test(raw) && !PLAIN_NUMBER_RE.test(raw)
      ? `'${raw}`
      : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Serializes a header row and data rows into an RFC-4180 CSV string. */
export function rowsToCsv(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>
): string {
  return [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ].join("\n");
}

export type CsvExportCardRow = {
  category: string;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  condition: string;
  status?: string;
  quantity: number;
  costBasisCents: number;
  marketValueCents: number;
  collectionId: string | null;
  attributes: string;
  notes: string;
};

function getExportFieldValue(
  row: CsvExportCardRow,
  attrs: Record<string, unknown>,
  collectionNamesById: Record<string, string>,
  key: CsvFieldKey
): string {
  switch (key) {
    case "category":
      return escapeCsvCell(row.category);
    case "name":
      return escapeCsvCell(row.name);
    case "set_name":
      return escapeCsvCell(row.setName);
    case "card_number":
      return escapeCsvCell(row.cardNumber);
    case "year":
      return escapeCsvCell(row.year);
    case "condition":
      return escapeCsvCell(row.condition);
    case "status":
      return escapeCsvCell(row.status ?? "vaulted");
    case "quantity":
      return escapeCsvCell(row.quantity);
    case "cost_basis":
      return escapeCsvCell((row.costBasisCents / 100).toFixed(2));
    case "market_value":
      return escapeCsvCell((row.marketValueCents / 100).toFixed(2));
    case "collection":
      return escapeCsvCell(row.collectionId ? collectionNamesById[row.collectionId] ?? "" : "");
    case "player":
      return escapeCsvCell(typeof attrs.player === "string" ? attrs.player : "");
    case "team":
      return escapeCsvCell(typeof attrs.team === "string" ? attrs.team : "");
    case "parallel":
      return escapeCsvCell(typeof attrs.parallel === "string" ? attrs.parallel : "");
    case "is_rookie":
      return escapeCsvCell(attrs.isRookie ? "true" : "");
    case "finish":
      return escapeCsvCell(typeof attrs.finish === "string" ? attrs.finish : "");
    case "grade_company":
      return escapeCsvCell(typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : "");
    case "grade_value":
      return escapeCsvCell(typeof attrs.gradeValue === "string" ? attrs.gradeValue : "");
    case "notes":
      return escapeCsvCell(row.notes);
  }
}

export function cardsToCsv(
  rows: CsvExportCardRow[],
  collectionNamesById: Record<string, string> = {},
  customColumns?: CsvExportColumn[]
): string {
  const columns: CsvExportColumn[] =
    customColumns && customColumns.length > 0
      ? customColumns
      : CSV_FIELDS.map((f) => ({ key: f.key, header: f.key }));

  const header = columns.map((col) => escapeCsvCell(col.header)).join(",");

  const lines = rows.map((row) => {
    const attrs = safeJsonParse<Record<string, unknown>>(row.attributes, {});

    return columns
      .map((col) => getExportFieldValue(row, attrs, collectionNamesById, col.key))
      .join(",");
  });

  return [header, ...lines].join("\n");
}
