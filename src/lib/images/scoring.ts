import type {
  CardImageLookupTarget,
  ImageCandidate,
  ImageConfidenceTier,
} from "./resolver";

const SET_STOPWORDS = new Set(["the", "of", "and", "series", "set", "edition", "cards", "card"]);

const SLAB_KEYWORDS_RE =
  /\b(psa\s*\d+|bgs\s*\d+(?:\.\d+)?|cgc\s*\d+(?:\.\d+)?|sgc\s*\d+|gem\s+mint|graded|slab|cert\s*#?)\b/i;

const PARALLEL_OR_VARIANT_RE =
  /\b(variation|sp|ssp|silver|cracked\s+ice|ice\s+prizm|sparkle|choice|disco|fast\s+break|red\s+white\s+blue|rwb|mosaic|refractor|hyper|pulsar|wave|scope|shimmer|snakeskin|tiger\s+stripe|mojo|auto|autograph|patch|relic|memorabilia)\b/i;

const PHONE_PHOTO_RE = /\b(in\s+hand|actual\s+card|you\s+get|see\s+pics?|raw\s+photo)\b/i;

const TITLE_SPAM_RE =
  /\b(free\s+ship|fast\s+ship|look!?|hot|invest|must\s+see|fire|l@@k|nr|no\s+reserve|rare!+)\b/gi;

export function normalizeCardSearchName(rawName: string): string {
  return rawName
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeAlphaNum(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function scoreImageHost(
  url: string,
  options: { isGraded?: boolean; gradeCompany?: string | null } = {}
): number {
  try {
    const host = new URL(url).hostname.toLowerCase();
    // Tier 0: clean flat-scan catalog hosts
    if (
      host.endsWith(".comc.com") ||
      host === "comc.com" ||
      host.endsWith(".tcdb.com") ||
      host === "tcdb.com" ||
      host.endsWith(".sportscardspro.com") ||
      host.endsWith(".cardladder.com") ||
      host.endsWith(".beckett.com") ||
      host.endsWith(".paniniamerica.net") ||
      host.endsWith(".topps.com") ||
      host === "cards.scryfall.io" ||
      host.endsWith(".tcgdex.net")
    ) {
      return 0;
    }
    // PSA slab scans are Tier 0 only when the target card itself is graded PSA
    if (host.endsWith(".psacard.com") || host === "psacard.com") {
      return options.isGraded &&
        (options.gradeCompany ?? "").toUpperCase().includes("PSA")
        ? 0
        : 1;
    }
    // Tier 1: mixed marketplace photos (often hand-held)
    if (
      host === "i.ebayimg.com" ||
      host === "m.media-amazon.com" ||
      host === "images.pristineauction.com"
    ) {
      return 1;
    }
    if (host.includes("kronozio")) {
      return 3;
    }
    return 2;
  } catch {
    return 3;
  }
}

/**
 * Scores how closely an image candidate matches the target card's metadata (`0–100`).
 * Rebalanced so metadata alone sits around ~88–92 and only clean variant/host matches hit 95–100.
 */
export function scoreImageCandidate(
  target: CardImageLookupTarget,
  candidate: Pick<ImageCandidate, "url" | "source" | "title" | "subtitle">
): { confidenceScore: number; confidenceTier: ImageConfidenceTier } {
  const haystack = `${candidate.title} ${candidate.subtitle ?? ""}`.toLowerCase();
  const isGraded = target.condition?.toUpperCase() === "GRADED";
  const targetParallel = (target.parallel ?? "").trim().toLowerCase();
  const targetVariation = (target.variation ?? "").trim().toLowerCase();
  const targetSubset = (target.subset ?? "").trim().toLowerCase();
  const targetSerial = (target.serialNumber ?? "").trim().toLowerCase();
  const targetSetCode = (target.setCode ?? "").trim().toLowerCase();
  const isBaseCard =
    (!targetParallel || targetParallel === "base") && !targetVariation && !targetSubset;

  let score =
    candidate.source === "catalog"
      ? 52
      : candidate.source === "searxng"
        ? 30
        : 48;

  // 1. Card / player name tokens
  const cleanName = normalizeCardSearchName(target.name);
  const nameTokens = tokenizeAlphaNum(cleanName);
  if (nameTokens.length > 0) {
    const hits = nameTokens.filter((t) => haystack.includes(t)).length;
    if (hits === nameTokens.length) score += 22;
    else if (hits >= Math.ceil(nameTokens.length / 2)) score += 9;
    else score -= 25;
  }

  // 2. Set / brand tokens (+ canonical setCode bonus)
  const setTokens = tokenizeAlphaNum(target.setName).filter((t) => !SET_STOPWORDS.has(t));
  if (setTokens.length > 0) {
    const hits = setTokens.filter((t) => haystack.includes(t)).length;
    const ratio = hits / setTokens.length;
    if (ratio >= 0.6) score += 13;
    else if (hits > 0) score += 6;
  }
  if (targetSetCode && candidate.url.toLowerCase().includes(`/${targetSetCode}`)) {
    score += 5;
  }

  // 3. Card number match / mismatch penalty
  const rawNum = target.cardNumber.trim().replace(/^#/, "");
  if (rawNum) {
    const baseNum = rawNum.split("/")[0]?.trim() ?? rawNum;
    const unpadded = baseNum.replace(/^0+(?=\d)/, "");
    const numVariants = Array.from(
      new Set([baseNum.toLowerCase(), unpadded.toLowerCase()])
    ).filter(Boolean);
    const hasExactNum = numVariants.some((nv) => {
      const escaped = nv.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:#|\\b)${escaped}(?:/\\d+|\\b)`, "i").test(haystack);
    });
    if (hasExactNum) {
      score += 13;
    } else {
      const otherHashMatch = haystack.match(/#([a-z0-9-]{1,10})\b/i);
      if (otherHashMatch && !numVariants.includes(otherHashMatch[1].toLowerCase())) {
        score -= 18;
      }
    }
  }

  // 4. Year match / mismatch penalty
  if (target.year) {
    const yearStr = String(target.year);
    if (haystack.includes(yearStr)) {
      score += 9;
    } else {
      const otherYear = haystack.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
      if (otherYear && otherYear[1] !== yearStr) {
        score -= 15;
      }
    }
  }

  // 5. Web search noise, condition/slab match, parallel match & clean-scan host preference
  if (candidate.source === "searxng") {
    if (/\b(lot|bundle|booster\s+box|case\s+break|back\s+of\s+card|checklist)\b/i.test(haystack)) {
      score -= 20;
    }

    // Condition / slab match (do not penalize clean flat scans for graded cards)
    let isPsaHost = false;
    try {
      const host = new URL(candidate.url).hostname.toLowerCase();
      isPsaHost = host === "psacard.com" || host.endsWith(".psacard.com");
    } catch {
      isPsaHost = false;
    }
    const hasSlabCue = SLAB_KEYWORDS_RE.test(haystack) || isPsaHost;
    if (!isGraded && hasSlabCue) {
      score -= 18;
    } else if (isGraded && hasSlabCue) {
      score += 6;
    }

    // Parallel / variation / subset / serial match
    if (isBaseCard) {
      if (PARALLEL_OR_VARIANT_RE.test(haystack)) {
        score -= 16;
      }
    } else {
      if (targetParallel && haystack.includes(targetParallel)) score += 6;
      if (targetVariation && haystack.includes(targetVariation)) score += 8;
      if (targetSubset && haystack.includes(targetSubset)) score += 6;
    }

    if (targetSerial) {
      const serialDigits = targetSerial.replace(/[^0-9/]/g, "");
      if (serialDigits && haystack.includes(serialDigits)) score += 6;
    }

    if (target.isRookie && /\b(rc|rookie)\b/i.test(haystack)) {
      score += 4;
    }

    // Marketplace hand-held photo wording penalty
    if (PHONE_PHOTO_RE.test(haystack)) {
      score -= 8;
    }

    // Clean flat-scan host bonus vs. marketplace/unknown
    const hostRank = scoreImageHost(candidate.url, {
      isGraded,
      gradeCompany: target.gradeCompany,
    });
    if (hostRank === 0) score += 10;
    else if (hostRank === 1) score += 3;
    else if (hostRank === 3) score -= 12;
  }

  const confidenceScore = Math.max(0, Math.min(100, Math.round(score)));
  const confidenceTier: ImageConfidenceTier =
    confidenceScore >= 80 ? "high" : confidenceScore >= 55 ? "medium" : "low";
  return { confidenceScore, confidenceTier };
}

/** Parses a SearXNG resolution string like `"800 x 1120"` or `"800x1120"`. */
export function parseResolution(
  raw?: string
): { width: number; height: number; pixels: number; isPortraitCard: boolean } | null {
  if (!raw) return null;
  const match = raw.match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const ratio = width / height;
  // Standard trading card aspect ratio is ~5:7 (0.714)
  return { width, height, pixels: width * height, isPortraitCard: ratio >= 0.6 && ratio <= 0.85 };
}

/** Scores title cleanliness for deterministic tie-breaking (lower = cleaner). */
export function scoreTitleNoise(title: string): number {
  const spamHits = (title.match(TITLE_SPAM_RE) ?? []).length;
  return spamHits * 100 + title.trim().length;
}
