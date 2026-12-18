export type PriceConfidence = "high" | "medium" | "low";

export interface NormalizedValuation {
  marketValueCents: number;
  listedPriceCents?: number;
  sampleCount: number;
  confidence: PriceConfidence;
  source: "api" | "inferred" | "sale";
  sourceDetail: string;
}

export function computeMedian(sorted: number[]): number {
  const len = sorted.length;
  if (len === 0) return 0;
  const mid = Math.floor(len / 2);
  if (len % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Normalizes 1 -> 5+ comp observations into a single integer-cent valuation
 * with confidence scoring and outlier protection:
 * - 1 obs: Low (1/5), spike-clamped to [0.33x, 3x] against priorBaselineCents
 * - 2-4 obs: Medium (N/5), outlier-damped median
 * - 5+ obs: High (5+), trimmed median (drops top/bottom 15% when N >= 6)
 */
export function normalizeCompObservations(
  observationsCents: number[],
  options: {
    priorBaselineCents?: number | null;
    sourceDetail?: string;
    source?: "api" | "inferred" | "sale";
  } = {}
): NormalizedValuation | null {
  const valid = observationsCents
    .filter((c) => Number.isFinite(c) && c > 0)
    .map((c) => Math.round(c))
    .sort((a, b) => a - b);

  if (valid.length === 0) return null;

  const source = options.source ?? "api";
  const sourceDetail = options.sourceDetail ?? "multi-source";

  if (valid.length === 1) {
    let val = valid[0];
    const prior = options.priorBaselineCents ?? 0;
    if (prior > 0) {
      const minAllowed = Math.max(1, Math.round(prior * 0.33));
      const maxAllowed = Math.max(minAllowed, Math.round(prior * 3));
      val = Math.min(maxAllowed, Math.max(minAllowed, val));
    }
    return {
      marketValueCents: val,
      sampleCount: 1,
      confidence: "low",
      source,
      sourceDetail,
    };
  }

  if (valid.length <= 4) {
    const rawMedian = computeMedian(valid);
    // Dampen extreme single-listing spikes when 3-4 comps exist
    const filtered =
      valid.length >= 3
        ? valid.filter((v) => v <= rawMedian * 3 && v >= rawMedian * 0.25)
        : valid;
    const finalSet = filtered.length > 0 ? filtered : valid;
    return {
      marketValueCents: computeMedian(finalSet),
      sampleCount: valid.length,
      confidence: "medium",
      source,
      sourceDetail,
    };
  }

  // 5+ observations -> High confidence trimmed median
  const trimCount = valid.length >= 6 ? Math.floor(valid.length * 0.15) : 0;
  const trimmed = trimCount > 0 ? valid.slice(trimCount, valid.length - trimCount) : valid;
  return {
    marketValueCents: computeMedian(trimmed.length > 0 ? trimmed : valid),
    sampleCount: valid.length,
    confidence: "high",
    source,
    sourceDetail,
  };
}

/** Wraps direct catalog/market-feed prices (Scryfall, TCGdex, TCGCSV) as High confidence. */
export function normalizeDirectFeedPrice(
  priceCents: number,
  sourceDetail: string,
  sampleCount = 5
): NormalizedValuation | null {
  if (!Number.isFinite(priceCents) || priceCents <= 0) return null;
  return {
    marketValueCents: Math.round(priceCents),
    sampleCount: Math.max(1, sampleCount),
    confidence: sampleCount >= 5 ? "high" : sampleCount >= 2 ? "medium" : "low",
    source: "api",
    sourceDetail,
  };
}

/**
 * Estimates a graded slab valuation from a known Raw baseline when direct slab comps are absent.
 */
export function estimateCrossGradePrice(
  rawCents: number,
  gradeValue?: string | null
): NormalizedValuation | null {
  if (!Number.isFinite(rawCents) || rawCents <= 0) return null;
  const numericGrade = Number.parseFloat((gradeValue ?? "").replace(/[^0-9.]/g, ""));
  let multiplier = 1.35;
  if (Number.isFinite(numericGrade)) {
    if (numericGrade >= 10) multiplier = 3.2;
    else if (numericGrade >= 9.5) multiplier = 2.1;
    else if (numericGrade >= 9) multiplier = 1.45;
    else if (numericGrade >= 8) multiplier = 1.05;
    else multiplier = 0.85;
  }
  return {
    marketValueCents: Math.max(1, Math.round(rawCents * multiplier)),
    sampleCount: 1,
    confidence: "low",
    source: "inferred",
    sourceDetail: "cross-grade-estimate",
  };
}

/**
 * Normalizes active listing / asking prices into a trimmed median (integer cents).
 * Asking prices are never used as realized market value; they track current supply & spread.
 */
export function normalizeListedObservations(observationsCents: number[]): number {
  const valid = observationsCents
    .filter((c) => Number.isFinite(c) && c > 0)
    .map((c) => Math.round(c))
    .sort((a, b) => a - b);

  if (valid.length === 0) return 0;
  const trimCount = valid.length >= 6 ? Math.floor(valid.length * 0.15) : 0;
  const trimmed = trimCount > 0 ? valid.slice(trimCount, valid.length - trimCount) : valid;
  return computeMedian(trimmed.length > 0 ? trimmed : valid);
}

/**
 * Computes percentage spread between active listed price and sold market value.
 * Positive values indicate asks sit above recent sold comps (e.g. +45 = Ask 45% above Sold).
 */
export function computeAskSpreadPercent(
  marketValueCents: number,
  listedPriceCents: number
): number | null {
  if (marketValueCents <= 0 || listedPriceCents <= 0) return null;
  return Math.round(((listedPriceCents - marketValueCents) / marketValueCents) * 100);
}

const RAW_CONDITION_MULTIPLIERS: Record<string, number> = {
  NM: 1.0,
  LP: 0.85,
  MP: 0.7,
  HP: 0.5,
  DMG: 0.3,
};

/**
 * Adjusts a Near Mint (NM) raw TCG feed price for non-NM conditions.
 * Returns the input unchanged for `NM`, `GRADED`, or unknown conditions.
 */
export function applyConditionMultiplier(nmPriceCents: number, condition: string): number {
  if (!Number.isFinite(nmPriceCents) || nmPriceCents <= 0) return 0;
  const multiplier = RAW_CONDITION_MULTIPLIERS[condition.toUpperCase()];
  if (multiplier === undefined || multiplier === 1.0) return Math.round(nmPriceCents);
  return Math.max(1, Math.round(nmPriceCents * multiplier));
}
