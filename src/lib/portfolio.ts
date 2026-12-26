import type { CardCategory } from "./validation";

export interface PortfolioCardItem {
  category: CardCategory;
  quantity: number;
  costBasisCents: number;
  costBasisSource?: string;
  marketValueCents: number;
}

export interface CategoryBreakdown {
  category: CardCategory;
  cardCount: number;
  totalQuantity: number;
  costBasisCents: number;
  marketValueCents: number;
  gainLossCents: number;
}

export interface PortfolioSummary {
  uniqueCards: number;
  totalQuantity: number;
  totalCostBasisCents: number;
  totalMarketValueCents: number;
  unrealizedGainLossCents: number;
  roiPercent: number | null;
  trackedCostBasisCents: number;
  trackedMarketValueCents: number;
  trackedGainLossCents: number;
  trackedCardCount: number;
  untrackedCostCardCount: number;
  byCategory: Record<CardCategory, CategoryBreakdown>;
}

export function parseDollarsToCents(raw: string | number): number {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0) {
      throw new Error(`Invalid dollar amount: ${raw}`);
    }
    return Math.round(raw * 100);
  }
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (cleaned === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error(`Invalid dollar amount: "${raw}"`);
  }
  const [dollars, cents = ""] = cleaned.split(".");
  return Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
}

/** Non-throwing dollar parser for live UI inputs (accepts empty string as 0, rejects partial/invalid input with null). */
export function tryParseDollarsToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (cleaned === "") return 0;
  if (!/^\d*(?:\.\d{0,2})?$/.test(cleaned) || cleaned === ".") return null;
  const [dollars = "0", cents = ""] = cleaned.split(".");
  const parsed = Number(dollars || "0") * 100 + Number(cents.padEnd(2, "0"));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function calculatePercentChange(
  deltaCents: number,
  baselineCents: number,
  decimals = 2
): number | null {
  if (!Number.isFinite(baselineCents) || baselineCents <= 0) return null;
  if (!Number.isFinite(deltaCents)) return null;
  return Number(((deltaCents / baselineCents) * 100).toFixed(decimals));
}

export function formatCents(cents: number): string {
  const negative = cents < 0;
  const absDollars = Math.abs(cents) / 100;
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(absDollars);
  return negative ? `-${formatted}` : formatted;
}

export interface SaleSummaryItem {
  quantity: number;
  costBasisCents: number;
  salePriceCents: number;
  feesCents?: number;
  shippingCents?: number;
}

export interface SalesSummary {
  totalSalesCount: number;
  totalQuantitySold: number;
  totalProceedsCents: number;
  totalFeesCents: number;
  totalShippingCents: number;
  netProceedsCents: number;
  totalCostBasisCents: number;
  realizedGainLossCents: number;
}

export function calculateSalesSummary(items: SaleSummaryItem[]): SalesSummary {
  let totalQuantitySold = 0;
  let totalProceedsCents = 0;
  let totalFeesCents = 0;
  let totalShippingCents = 0;
  let totalCostBasisCents = 0;

  for (const item of items) {
    const qty = Math.max(0, item.quantity);
    totalQuantitySold += qty;
    totalProceedsCents += item.salePriceCents * qty;
    totalFeesCents += Math.max(0, item.feesCents ?? 0);
    totalShippingCents += Math.max(0, item.shippingCents ?? 0);
    totalCostBasisCents += item.costBasisCents * qty;
  }

  const netProceedsCents = totalProceedsCents - totalFeesCents - totalShippingCents;

  return {
    totalSalesCount: items.length,
    totalQuantitySold,
    totalProceedsCents,
    totalFeesCents,
    totalShippingCents,
    netProceedsCents,
    totalCostBasisCents,
    realizedGainLossCents: netProceedsCents - totalCostBasisCents,
  };
}

export function calculatePortfolioSummary(
  items: PortfolioCardItem[],
  activeCategories?: readonly string[]
): PortfolioSummary {
  const emptyBreakdown = (category: CardCategory): CategoryBreakdown => ({
    category,
    cardCount: 0,
    totalQuantity: 0,
    costBasisCents: 0,
    marketValueCents: 0,
    gainLossCents: 0,
  });

  const byCategory: Record<CardCategory, CategoryBreakdown> = {};
  for (const cat of activeCategories ?? []) {
    byCategory[cat] = emptyBreakdown(cat);
  }

  let totalQuantity = 0;
  let totalCostBasisCents = 0;
  let totalMarketValueCents = 0;
  let trackedCostBasisCents = 0;
  let trackedMarketValueCents = 0;
  let trackedCardCount = 0;
  let untrackedCostCardCount = 0;

  for (const item of items) {
    const qty = Math.max(0, item.quantity);
    const cost = item.costBasisCents * qty;
    const market = item.marketValueCents * qty;
    const isTrackedCost = item.costBasisSource !== "unknown" || item.costBasisCents > 0;

    totalQuantity += qty;
    totalCostBasisCents += cost;
    totalMarketValueCents += market;
    if (isTrackedCost) {
      trackedCostBasisCents += cost;
      trackedMarketValueCents += market;
      trackedCardCount += 1;
    } else {
      untrackedCostCardCount += 1;
    }

    if (!byCategory[item.category]) {
      byCategory[item.category] = emptyBreakdown(item.category);
    }
    const bucket = byCategory[item.category];
    bucket.cardCount += 1;
    bucket.totalQuantity += qty;
    bucket.costBasisCents += cost;
    bucket.marketValueCents += market;
    bucket.gainLossCents = bucket.marketValueCents - bucket.costBasisCents;
  }

  const trackedGainLossCents = trackedMarketValueCents - trackedCostBasisCents;
  const unrealizedGainLossCents = trackedGainLossCents;
  const roiPercent = calculatePercentChange(trackedGainLossCents, trackedCostBasisCents, 2);

  return {
    uniqueCards: items.length,
    totalQuantity,
    totalCostBasisCents,
    totalMarketValueCents,
    unrealizedGainLossCents,
    roiPercent,
    trackedCostBasisCents,
    trackedMarketValueCents,
    trackedGainLossCents,
    trackedCardCount,
    untrackedCostCardCount,
    byCategory,
  };
}
