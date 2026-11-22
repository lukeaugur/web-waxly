import { parseDollarsToCents } from "./portfolio";
import {
  CARD_STATUSES,
  CATEGORIES,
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
export function inspectCsvPreview(csvText: string): CsvPreview {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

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

function normalizeCategory(raw: string): CardCategory {
  const val = raw.trim().toLowerCase();
  if (val === "magic" || val === "magic: the gathering") return "mtg";
  if (val === "pokémon" || val === "pkmn") return "pokemon";
  if ((CATEGORIES as readonly string[]).includes(val)) {
    return val as CardCategory;
  }
  throw new Error(`Unsupported category "${raw}"`);
}

function normalizeStatus(raw: string | undefined): CardStatus {
  if (!raw || raw.trim() === "") return "vaulted";
  const val = raw.trim().toLowerCase().replace(/\s+/g, "_");
  if ((CARD_STATUSES as readonly string[]).includes(val)) {
    return val as CardStatus;
  }
  throw new Error(`Unsupported status "${raw}"`);
}

function normalizeCondition(raw: string | undefined): CardCondition {
  if (!raw || raw.trim() === "") return "NM";
  const val = raw.trim().toUpperCase();
  if ((CONDITIONS as readonly string[]).includes(val)) {
    return val as CardCondition;
  }
  throw new Error(`Unsupported condition "${raw}"`);
}

export function parseCardsCsv(
  csvText: string,
  columnMapping?: Record<string, string>
): CsvParseResult {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return {
      rows: [],
      errors: [{ line: 1, message: "CSV must include a header row and at least one data row" }],
    };
  }

  const rawHeaders = splitCsvLine(lines[0]);
  const normalizedMapping = new Map<string, string>();
  if (columnMapping) {
    for (const [src, target] of Object.entries(columnMapping)) {
      normalizedMapping.set(src.trim().toLowerCase(), target.trim());
    }
  }

  const targetHeaders = rawHeaders.map((h) => {
    const lower = h.trim().toLowerCase();
    if (!columnMapping) return lower;
    return (columnMapping[h] ?? normalizedMapping.get(lower) ?? "").trim();
  });

  const rows: ParsedCsvRow[] = [];
  const errors: CsvParseError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const lineNum = i + 1;
    try {
      const values = splitCsvLine(lines[i]);
      const record: Record<string, string> = {};
      targetHeaders.forEach((header, idx) => {
        if (!header) return;
        record[header] = values[idx] ?? "";
      });

      const category = normalizeCategory(record.category || "");
      const condition = normalizeCondition(record.condition);
      const status = normalizeStatus(record.status);
      const quantity = record.quantity ? Number(record.quantity) : 1;
      const year = record.year ? Number(record.year) : null;

      const attributes =
        category === "mtg" || category === "pokemon"
          ? {
              ...(record.finish ? { finish: record.finish.toLowerCase() } : {}),
            }
          : {
              ...(record.player ? { player: record.player } : {}),
              ...(record.team ? { team: record.team } : {}),
              ...(record.parallel ? { parallel: record.parallel } : {}),
              ...(record.is_rookie
                ? { isRookie: ["true", "1", "yes", "y"].includes(record.is_rookie.toLowerCase()) }
                : {}),
              ...(record.grade_company ? { gradeCompany: record.grade_company } : {}),
              ...(record.grade_value ? { gradeValue: record.grade_value } : {}),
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

function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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
    let attrs: Record<string, unknown> = {};
    try {
      attrs = JSON.parse(row.attributes) as Record<string, unknown>;
    } catch {
      attrs = {};
    }

    return columns
      .map((col) => getExportFieldValue(row, attrs, collectionNamesById, col.key))
      .join(",");
  });

  return [header, ...lines].join("\n");
}
