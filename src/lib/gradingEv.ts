import { isSportsCategory } from "./categories";
import type { PreGradeHint } from "./scanner";

export interface GradingFeePreset {
  id: string;
  label: string;
  feeCents: number;
}

export const GRADING_FEE_PRESETS: readonly GradingFeePreset[] = [
  { id: "psa_bulk", label: "PSA Bulk ($19)", feeCents: 1900 },
  { id: "psa_value", label: "PSA Value ($25)", feeCents: 2500 },
  { id: "psa_plus", label: "PSA Plus ($40)", feeCents: 4000 },
  { id: "cgc_bulk", label: "CGC ($15)", feeCents: 1500 },
  { id: "sgc", label: "SGC ($18)", feeCents: 1800 },
] as const;

export interface GradingEvInput {
  rawValueCents: number;
  psa9ValueCents: number;
  psa10ValueCents: number;
  gradingFeeCents: number;
  shippingInsuranceCents: number;
  gemRatePercent: number;
  sellingFeePercent?: number;
}

export type GradingVerdict = "grade" | "borderline" | "keep_raw";

export interface GradingEvResult {
  totalGradingCostCents: number;
  netRawCents: number;
  netPsa9Cents: number;
  netPsa10Cents: number;
  expectedGradedValueCents: number;
  expectedGainCents: number;
  breakEvenGemRatePercent: number | null;
  verdict: GradingVerdict;
}

function applySellerFee(valueCents: number, sellingFeePercent: number): number {
  const clamped = Math.max(0, Math.min(50, sellingFeePercent));
  return Math.round(Math.max(0, valueCents) * (1 - clamped / 100));
}

/**
 * Computes integer-cent Expected Value (EV) and break-even gem rate for grading a raw card.
 */
export function calculateGradingEv(input: GradingEvInput): GradingEvResult {
  const gemPct = Math.max(0, Math.min(100, input.gemRatePercent));
  const gemProb = gemPct / 100;
  const sellerFeePct = input.sellingFeePercent ?? 0;

  const totalGradingCostCents =
    Math.max(0, Math.round(input.gradingFeeCents)) +
    Math.max(0, Math.round(input.shippingInsuranceCents));

  const netRawCents = applySellerFee(input.rawValueCents, sellerFeePct);
  const netPsa9Cents =
    applySellerFee(input.psa9ValueCents, sellerFeePct) - totalGradingCostCents;
  const netPsa10Cents =
    applySellerFee(input.psa10ValueCents, sellerFeePct) - totalGradingCostCents;

  const expectedGradedValueCents = Math.round(
    gemProb * netPsa10Cents + (1 - gemProb) * netPsa9Cents
  );
  const expectedGainCents = expectedGradedValueCents - netRawCents;

  let breakEvenGemRatePercent: number | null;
  if (netPsa9Cents >= netRawCents) {
    breakEvenGemRatePercent = 0;
  } else if (netPsa10Cents <= netRawCents || netPsa10Cents <= netPsa9Cents) {
    breakEvenGemRatePercent = null;
  } else {
    const ratio = (netRawCents - netPsa9Cents) / (netPsa10Cents - netPsa9Cents);
    breakEvenGemRatePercent = Number(Math.max(0, Math.min(100, ratio * 100)).toFixed(1));
  }

  let verdict: GradingVerdict = "keep_raw";
  if (expectedGainCents >= 1500 || (expectedGainCents > 0 && netPsa9Cents >= netRawCents)) {
    verdict = "grade";
  } else if (expectedGainCents > -500) {
    verdict = "borderline";
  }

  return {
    totalGradingCostCents,
    netRawCents,
    netPsa9Cents,
    netPsa10Cents,
    expectedGradedValueCents,
    expectedGainCents,
    breakEvenGemRatePercent,
    verdict,
  };
}

/**
 * Provides baseline PSA 9 & PSA 10 value estimates from raw market value when live comps aren't loaded yet.
 */
export function estimateGradeValuesFromRaw(
  rawValueCents: number,
  category: string
): { psa9ValueCents: number; psa10ValueCents: number } {
  const base = Math.max(0, Math.round(rawValueCents));
  const sports = isSportsCategory(category);
  return {
    psa9ValueCents: Math.round(base * (sports ? 1.6 : 1.4)),
    psa10ValueCents: Math.round(base * (sports ? 3.8 : 3.0)),
  };
}

/**
 * Suggests an initial PSA 10 probability from Vision AI pre-grade hints or card condition.
 */
export function suggestGemRateFromCard(params: {
  condition?: string | null;
  preGrade?: PreGradeHint | null;
}): number {
  const est = params.preGrade?.estimatedGrade?.toUpperCase() ?? "";
  if (est.includes("10")) return 65;
  if (est.includes("9.5")) return 50;
  if (est.includes("9")) return 35;
  if (est.includes("8")) return 12;

  switch (params.condition) {
    case "NM":
      return 45;
    case "LP":
      return 15;
    case "MP":
    case "HP":
    case "DMG":
      return 5;
    default:
      return 40;
  }
}
