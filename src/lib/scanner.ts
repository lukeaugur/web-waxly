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
const TCG_NUM_REGEX = /\b(\d{1,4})\s*\/\s*\d{1,4}\b/;
const CARD_NUM_REGEX = /(?:#|\bNO\.?\s+)([A-Z0-9-]{1,10})\b/i;
const FOOTER_OR_RULES_REGEX =
  /\b(nintendo|creatures|game\s*freak|weakness|resistance|retreat|illus\.?|during your|opponent|damage|pouches|cheeks|mouse pok|wizards of the coast|ht\s*:|wt\s*:|lbs\.?|legendary creature|phyrexian|sorcery|instant|enchantment|planeswalker|rookie ticket)\b|^creature\s|\bNO\.?\s*\d{3,4}\b/i;
const HEADER_PREFIX_NOISE_REGEX = /^(?:BASIC|STAGE\s*[12]|MEGA|TRAINER|SUPPORTER|ITEM|STADIUM)\b[\s,.;:-]*/i;
const SPORTS_POS_PREFIX_REGEX = /^(?:OF|RB|QB|WR|TE|FB|LB|DB|CB|DE|DT|OL|DL|PG|SG|SF|PF|1B|2B|3B|SS|LF|CF|RF|DH|SP|RP|P|C)\b[\s,.;:-]+/;
const SPORTS_POS_SUFFIX_REGEX = /[\s,.;:-]+(?:OF|RB|QB|WR|TE|FB|LB|DB|CB|DE|DT|OL|DL|PG|SG|SF|PF|1B|2B|3B|SS|LF|CF|RF|DH|SP|RP|P|C)$/;
const SPORTS_BRAND_OR_SET_REGEX =
  /\b(topps|panini|prizm|bowman|upper\s+deck|fleer|donruss|optic|select|mosaic|chrome|update|heritage|finest|spectra|contenders|stadium\s+club|score|leaf|skybox|hoops)\b/i;
const SPORTS_TEAM_REGEX =
  /\b(texans|reds|yankees|dodgers|lakers|bulls|celtics|chiefs|bills|eagles|cowboys|packers|bears|bengals|ravens|steelers|broncos|patriots|dolphins|jets|giants|commanders|titans|colts|jaguars|falcons|saints|buccaneers|panthers|vikings|lions|seahawks|rams|cardinals|chargers|raiders|warriors|spurs|bucks|mavericks|heat|cavaliers|nuggets|suns|clippers|knicks|nets|76ers|hawks|magic|pacers|pistons|raptors|hornets|wizards|blazers|thunder|timberwolves|jazz|grizzlies|pelicans|kings|rockets|braves|mets|phillies|mariners|angels|royals|orioles|padres|brewers|astros|rangers|twins|tigers|athletics|cubs|marlins|nationals|diamondbacks|rockies|red\s+sox|white\s+sox|blue\s+jays|49ers|pirates|guardians|rays|brewers)\b/i;
const HP_OR_TRAILING_NOISE_REGEX = /\s+(?:HP\s*\d+|w\/\d+|[A-Za-z]{1,2}(?:\s+\d{1,3})+|\d{1,3})(?:\s+[A-Za-z]{1,3})*$/i;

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

const NON_SPORTS_TCG_CATEGORIES = new Set([
  "mtg",
  "pokemon",
  "yugioh",
  "lorcana",
  "one_piece",
  "flesh_and_blood",
  "star_wars_unlimited",
  "digimon",
  "weiss_schwarz",
  "dragon_ball",
  "cardfight_vanguard",
  "union_arena",
]);

export function parseOcrTextToCardDraft(
  text: string,
  categoryHint: CardCategory = "mtg"
): ScannedCardDraft {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/[^\w\s.,':/-]/g, " ").replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 2);

  const joined = lines.join(" ");

  const gradeMatch = joined.match(GRADE_REGEX);
  const gradeCompany = gradeMatch ? gradeMatch[1].toUpperCase() : undefined;
  const gradeValue = gradeMatch ? gradeMatch[2] : undefined;
  const condition: CardCondition = gradeCompany ? "GRADED" : "NM";

  const yearMatch = joined.match(YEAR_REGEX);
  const year = yearMatch ? Number(yearMatch[1]) : null;

  const tcgNumMatch = text.match(TCG_NUM_REGEX);
  const numMatch = text.match(CARD_NUM_REGEX);
  const cardNumber = tcgNumMatch ? tcgNumMatch[1] : numMatch ? numMatch[1] : "";

  const isRookie = /\b(RC|ROOKIE)\b/i.test(joined);

  const isSports = !NON_SPORTS_TCG_CATEGORIES.has(categoryHint);

  // Score candidate lines for card name rather than blindly picking line 0
  let bestLine = "";
  let bestScore = -Infinity;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (GRADE_REGEX.test(rawLine) && rawLine.replace(GRADE_REGEX, "").trim().length < 3) {
      continue;
    }
    if (FOOTER_OR_RULES_REGEX.test(rawLine)) continue;
    if (/^\d+$/.test(rawLine)) continue;

    let candidate = rawLine
      .replace(HEADER_PREFIX_NOISE_REGEX, "")
      .replace(HP_OR_TRAILING_NOISE_REGEX, "")
      .replace(GRADE_REGEX, "")
      .replace(YEAR_REGEX, "");
    if (cardNumber) {
      candidate = candidate.replace(
        new RegExp(`\\b${cardNumber.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"),
        ""
      );
    }
    candidate = candidate
      .replace(/\b(RC|ROOKIE)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    if (isSports) {
      candidate = candidate
        .replace(SPORTS_POS_PREFIX_REGEX, "")
        .replace(SPORTS_POS_SUFFIX_REGEX, "")
        .replace(/^[ilI|]\s+/, "")
        .replace(/\s+(?:[A-Z]{1,2}|[0-9]{1,2})$/, "")
        .trim();
    }

    if (candidate.length < 3 || !/[a-zA-Z]{3,}/.test(candidate)) continue;
    // Skip obvious OCR vowel-spam like "AIEEE" or "EEEEE"
    if (/([a-zA-Z])\1{2,}/.test(candidate)) continue;

    const words = candidate.split(/\s+/);
    const longWords = words.filter((w) => /^[a-zA-Z',.-]{3,}$/.test(w)).length;
    const shortNoiseTokens = words.filter(
      (w) =>
        w.length <= 2 &&
        !/^(?:[a-z]\.|[a-z]\.[a-z]\.?|s:p|ex|gx|v|of|in|to|on|the|and|de|la|el|jr\.?|sr\.?|ii|iii)$/i.test(
          w
        )
    ).length;
    if (longWords === 0) continue;

    const topBonus = !isSports
      ? i === 0
        ? 11
        : i === 1
          ? 8
          : i === 2
            ? 4
            : 0
      : i === 0 &&
          !SPORTS_BRAND_OR_SET_REGEX.test(candidate) &&
          !SPORTS_TEAM_REGEX.test(candidate)
        ? 8
        : 0;
    const sportsPairBonus =
      isSports &&
      longWords >= 2 &&
      words.length <= 4 &&
      !SPORTS_TEAM_REGEX.test(candidate)
        ? 12
        : 0;
    const sportsBrandPenalty =
      isSports && (SPORTS_BRAND_OR_SET_REGEX.test(candidate) || SPORTS_TEAM_REGEX.test(candidate))
        ? -18
        : 0;
    const score =
      topBonus +
      sportsPairBonus +
      sportsBrandPenalty +
      Math.min(longWords, 2) * 10 -
      shortNoiseTokens * 6 -
      (words.length > 5 ? (words.length - 5) * 4 : 0) -
      i * 0.05;

    if (score > bestScore) {
      bestScore = score;
      bestLine = candidate;
    }
  }

  const cleanedName = bestLine;

  return {
    category: categoryHint,
    name: cleanedName,
    cardNumber,
    year,
    condition,
    ...(isSports && cleanedName ? { player: cleanedName } : {}),
    ...(isRookie ? { isRookie: true } : {}),
    ...(gradeCompany ? { gradeCompany } : {}),
    ...(gradeValue ? { gradeValue } : {}),
  };
}

/**
 * Extracts up to `maxCandidates` cleaned OCR query strings (stripping stray 1-char speckles
 * like `"Polluted j Delta"` -> `"Polluted Delta"`) for multi-line fuzzy catalog/web matching.
 */
export function extractOcrCandidateQueries(
  rawText: string,
  primaryName: string,
  maxCandidates: number = 4
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const pushCandidate = (raw: string) => {
    const cleaned = raw
      .replace(/[^\w\s.,':/-]/g, " ")
      // Remove isolated single-character OCR speckles between words (preserve initials like "C.J.")
      .replace(/\s+[a-zA-Z0-9]\s+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned.length < 3 || !/[a-zA-Z]{3,}/.test(cleaned)) return;
    if (FOOTER_OR_RULES_REGEX.test(cleaned)) return;
    if (/^(?:psa|bgs|cgc|sgc)\s*(?:gem|mint|\d)/i.test(cleaned)) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(cleaned);
  };

  if (primaryName) pushCandidate(primaryName);
  for (const line of rawText.split(/\r?\n/)) {
    if (out.length >= maxCandidates) break;
    const trimmed = line.trim();
    if (trimmed.length < 4 || trimmed.length > 60) continue;
    pushCandidate(trimmed);
  }
  return out.slice(0, maxCandidates);
}
