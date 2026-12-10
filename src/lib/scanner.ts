import type { CardCategory, CardCondition, CardStatus } from "./validation";

export interface PreGradeHint {
  centering?: string;
  corners?: string;
  edges?: string;
  surface?: string;
  estimatedGrade?: string;
  summary?: string;
}

export interface ScannedCardDraft {
  category?: CardCategory;
  name: string;
  setName?: string;
  cardNumber?: string;
  year?: number | null;
  condition?: CardCondition;
  status?: CardStatus;
  player?: string;
  team?: string;
  parallel?: string;
  isRookie?: boolean;
  gradeCompany?: string;
  gradeValue?: string;
  certNumber?: string;
  marketValueCents?: number;
  notes?: string;
  preGrade?: PreGradeHint;
}

const GRADE_REGEX = /\b(PSA|BGS|CGC|SGC)\s*(?:GEM\s*MT\s*|MINT\s*|NM-MT\s*)?(\d{1,2}(?:\.\d)?)\b/i;
const YEAR_REGEX = /\b(19[5-9]\d|20[0-3]\d)\b/;
const CARD_NUM_REGEX = /(?:#|NO\.?\s*)([A-Z0-9-]{1,10})\b/i;

export function parseSlabBarcode(
  raw: string
): { certNumber: string; company?: "PSA" | "BGS" | "CGC" } | null {
  const cleaned = raw.trim();
  if (/^\d{7,12}$/.test(cleaned)) {
    return { certNumber: cleaned };
  }

  const psaMatch = cleaned.match(/psacard\.com\/cert\/(\d{6,12})/i);
  if (psaMatch) {
    return { certNumber: psaMatch[1], company: "PSA" };
  }

  const cgcMatch = cleaned.match(/cgccards\.com\/certlookup\/(\d{6,12})/i);
  if (cgcMatch) {
    return { certNumber: cgcMatch[1], company: "CGC" };
  }

  const bgsMatch = cleaned.match(/beckett\.com\/.*?(?:item_id|cert)=?(\d{6,12})/i);
  if (bgsMatch) {
    return { certNumber: bgsMatch[1], company: "BGS" };
  }

  return null;
}

export function parseOcrTextToCardDraft(
  text: string,
  categoryHint: CardCategory = "mtg"
): ScannedCardDraft {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/[^\w\s.,'/-]/g, " ").replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 2);

  const joined = lines.join(" ");

  const gradeMatch = joined.match(GRADE_REGEX);
  const gradeCompany = gradeMatch ? gradeMatch[1].toUpperCase() : undefined;
  const gradeValue = gradeMatch ? gradeMatch[2] : undefined;
  const condition: CardCondition = gradeCompany ? "GRADED" : "NM";

  const yearMatch = joined.match(YEAR_REGEX);
  const year = yearMatch ? Number(yearMatch[1]) : null;

  const numMatch = text.match(CARD_NUM_REGEX);
  const cardNumber = numMatch ? numMatch[1] : "";

  const isRookie = /\b(RC|ROOKIE)\b/i.test(joined);

  // Pick the best candidate line for card name (skip pure grade/year/number/RC lines)
  const nameLine =
    lines.find((line) => {
      if (GRADE_REGEX.test(line) && line.replace(GRADE_REGEX, "").trim().length < 3) {
        return false;
      }
      const withoutNumOrRc = line
        .replace(cardNumber ? new RegExp(`\\b${cardNumber.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i") : /$^/, "")
        .replace(/\b(RC|ROOKIE)\b/gi, "")
        .replace(YEAR_REGEX, "")
        .trim();
      if (withoutNumOrRc.length < 3) return false;
      if (/^\d+$/.test(line)) return false;
      return /[a-zA-Z]{2,}/.test(withoutNumOrRc);
    }) ?? "";

  const cleanedName = nameLine
    .replace(GRADE_REGEX, "")
    .replace(YEAR_REGEX, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    category: categoryHint,
    name: cleanedName,
    cardNumber,
    year,
    condition,
    ...(categoryHint !== "mtg" && cleanedName ? { player: cleanedName } : {}),
    ...(isRookie ? { isRookie: true } : {}),
    ...(gradeCompany ? { gradeCompany } : {}),
    ...(gradeValue ? { gradeValue } : {}),
  };
}
