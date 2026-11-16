import { parseDollarsToCents } from "./portfolio";
import {
  CATEGORIES,
  CONDITIONS,
  createCardSchema,
  type CardCategory,
  type CardCondition,
  type CreateCardInput,
} from "./validation";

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
  if ((CATEGORIES as readonly string[]).includes(val)) {
    return val as CardCategory;
  }
  throw new Error(`Unsupported category "${raw}"`);
}

function normalizeCondition(raw: string | undefined): CardCondition {
  if (!raw || raw.trim() === "") return "NM";
  const val = raw.trim().toUpperCase();
  if ((CONDITIONS as readonly string[]).includes(val)) {
    return val as CardCondition;
  }
  throw new Error(`Unsupported condition "${raw}"`);
}

export function parseCardsCsv(csvText: string): CsvParseResult {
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

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const rows: ParsedCsvRow[] = [];
  const errors: CsvParseError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const lineNum = i + 1;
    try {
      const values = splitCsvLine(lines[i]);
      const record: Record<string, string> = {};
      headers.forEach((header, idx) => {
        record[header] = values[idx] ?? "";
      });

      const category = normalizeCategory(record.category || "");
      const condition = normalizeCondition(record.condition);
      const quantity = record.quantity ? Number(record.quantity) : 1;
      const year = record.year ? Number(record.year) : null;

      const attributes =
        category === "mtg"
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
