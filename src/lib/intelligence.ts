import type { CardCategory, CardCondition } from "./validation";

export interface CardRiskAlert {
  kind: "reprint" | "season";
  level: "amber" | "emerald" | "muted";
  label: string;
  detail: string;
}

const SPORT_SEASONS: Record<
  "baseball" | "basketball" | "football",
  { activeMonths: number[]; peakMonths: number[]; sportLabel: string }
> = {
  baseball: {
    activeMonths: [4, 5, 6, 7, 8, 9, 10],
    peakMonths: [9, 10],
    sportLabel: "MLB",
  },
  basketball: {
    activeMonths: [10, 11, 12, 1, 2, 3, 4, 5, 6],
    peakMonths: [4, 5, 6],
    sportLabel: "NBA",
  },
  football: {
    activeMonths: [9, 10, 11, 12, 1, 2],
    peakMonths: [1, 2],
    sportLabel: "NFL",
  },
};

export function evaluateCardRisk(
  input: {
    category: CardCategory;
    year: number | null;
    condition: CardCondition;
    marketValueCents: number;
  },
  nowMs: number = Date.now()
): CardRiskAlert | null {
  const now = new Date(nowMs);
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  if (input.category === "mtg" || input.category === "pokemon") {
    if (
      input.year &&
      input.year >= 1996 &&
      currentYear - input.year >= 3 &&
      input.marketValueCents >= 1500 &&
      input.condition !== "GRADED"
    ) {
      return {
        kind: "reprint",
        level: "amber",
        label: "Reprint Risk",
        detail: `Modern staple (${input.year}, ≥$15 raw) — exposed to reprint price drops.`,
      };
    }
    return null;
  }

  if (
    input.category !== "baseball" &&
    input.category !== "basketball" &&
    input.category !== "football"
  ) {
    return null;
  }
  const schedule = SPORT_SEASONS[input.category];
  if (!schedule) return null;

  if (schedule.peakMonths.includes(currentMonth)) {
    return {
      kind: "season",
      level: "emerald",
      label: "Peak Season",
      detail: `${schedule.sportLabel} playoff/championship window — peak buyer demand.`,
    };
  }

  if (schedule.activeMonths.includes(currentMonth)) {
    return {
      kind: "season",
      level: "emerald",
      label: "In Season",
      detail: `${schedule.sportLabel} regular season active.`,
    };
  }

  return {
    kind: "season",
    level: "muted",
    label: "Off-Season",
    detail: `${schedule.sportLabel} off-season — typically softer liquidity.`,
  };
}

export type LiquidityTier = "liquid" | "moderate" | "illiquid";

export interface LiquidityScore {
  tier: LiquidityTier;
  label: string;
  salesLast30Days: number;
  detail: string;
}

export function calculateLiquidityScore(
  sales: Array<{ soldAt?: string | null }>,
  nowMs: number = Date.now()
): LiquidityScore {
  const thirtyDaysAgo = nowMs - 30 * 86_400_000;
  let recentCount = 0;
  let parsedDates = 0;

  for (const s of sales) {
    if (!s.soldAt) continue;
    const ts = Date.parse(s.soldAt);
    if (Number.isFinite(ts)) {
      parsedDates++;
      if (ts >= thirtyDaysAgo) recentCount++;
    }
  }

  const effectiveCount = parsedDates > 0 ? recentCount : sales.length;

  if (effectiveCount >= 5) {
    return {
      tier: "liquid",
      label: "Liquid",
      salesLast30Days: effectiveCount,
      detail: `${effectiveCount} recent sold comps — high demand, sells quickly.`,
    };
  }
  if (effectiveCount >= 2) {
    return {
      tier: "moderate",
      label: "Moderate",
      salesLast30Days: effectiveCount,
      detail: `${effectiveCount} recent sold comps — steady demand.`,
    };
  }
  return {
    tier: "illiquid",
    label: "Illiquid",
    salesLast30Days: effectiveCount,
    detail: `${effectiveCount} recent sold comps — slower mover / niche market.`,
  };
}
