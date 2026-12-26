export interface MonthlyCashFlowPoint {
  key: string; // YYYY-MM
  label: string; // e.g. "Dec"
  spentCents: number;
  soldCents: number;
  netCents: number;
}

export interface MonthlyCashFlowSummary {
  months: MonthlyCashFlowPoint[];
  ytdSpentCents: number;
  ytdSoldCents: number;
  ytdNetCents: number;
}

export interface PriceTierBucket {
  id: string;
  label: string;
  cardCount: number;
  totalQuantity: number;
  totalValueCents: number;
  sharePercent: number;
}

interface CashFlowCardInput {
  quantity: number;
  costBasisCents: number;
  createdAt: number;
}

interface CashFlowSaleInput {
  quantity: number;
  salePriceCents: number;
  feesCents?: number;
  shippingCents?: number;
  soldAt: number;
}

interface PriceTierCardInput {
  quantity: number;
  marketValueCents: number;
}

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function toMonthKey(tsMs: number): string {
  const d = new Date(tsMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Computes trailing N-month Spent vs. Sold cash flow and YTD totals in integer cents. */
export function buildMonthlyCashFlow(
  cards: CashFlowCardInput[],
  sales: CashFlowSaleInput[],
  monthCount: number = 12,
  nowMs: number = Date.now()
): MonthlyCashFlowSummary {
  const safeCount = Math.max(1, Math.min(24, Math.trunc(monthCount)));
  const nowDate = new Date(nowMs);
  const currentYear = nowDate.getUTCFullYear();
  const currentMonth = nowDate.getUTCMonth();

  const months: MonthlyCashFlowPoint[] = [];
  const byKey = new Map<string, MonthlyCashFlowPoint>();

  for (let i = safeCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(currentYear, currentMonth - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const point: MonthlyCashFlowPoint = {
      key,
      label: MONTH_LABELS[d.getUTCMonth()],
      spentCents: 0,
      soldCents: 0,
      netCents: 0,
    };
    months.push(point);
    byKey.set(key, point);
  }

  let ytdSpentCents = 0;
  let ytdSoldCents = 0;

  for (const card of cards) {
    const qty = Math.max(0, card.quantity);
    const spent = Math.max(0, card.costBasisCents) * qty;
    if (spent <= 0) continue;
    const key = toMonthKey(card.createdAt);
    const bucket = byKey.get(key);
    if (bucket) bucket.spentCents += spent;
    if (new Date(card.createdAt).getUTCFullYear() === currentYear) {
      ytdSpentCents += spent;
    }
  }

  for (const sale of sales) {
    const qty = Math.max(0, sale.quantity);
    const grossProceeds = Math.max(0, sale.salePriceCents) * qty;
    const feesAndShipping = Math.max(0, sale.feesCents ?? 0) + Math.max(0, sale.shippingCents ?? 0);
    const netProceeds = grossProceeds - feesAndShipping;
    if (grossProceeds <= 0 && feesAndShipping <= 0) continue;
    const key = toMonthKey(sale.soldAt);
    const bucket = byKey.get(key);
    if (bucket) bucket.soldCents += netProceeds;
    if (new Date(sale.soldAt).getUTCFullYear() === currentYear) {
      ytdSoldCents += netProceeds;
    }
  }

  for (const point of months) {
    point.netCents = point.soldCents - point.spentCents;
  }

  return {
    months,
    ytdSpentCents,
    ytdSoldCents,
    ytdNetCents: ytdSoldCents - ytdSpentCents,
  };
}

const PRICE_TIER_DEFS = [
  { id: "budget", label: "$0 – $10", min: 0, max: 1000 },
  { id: "low", label: "$10 – $50", min: 1000, max: 5000 },
  { id: "mid", label: "$50 – $100", min: 5000, max: 10000 },
  { id: "high", label: "$100 – $500", min: 10000, max: 50000 },
  { id: "grail", label: "$500+", min: 50000, max: Infinity },
] as const;

/** Groups active cards into per-card price tiers to visualize bulk vs. grail concentration. */
export function buildPriceTierBreakdown(cards: PriceTierCardInput[]): PriceTierBucket[] {
  const buckets: PriceTierBucket[] = PRICE_TIER_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    cardCount: 0,
    totalQuantity: 0,
    totalValueCents: 0,
    sharePercent: 0,
  }));

  let grandTotalCents = 0;

  for (const card of cards) {
    const qty = Math.max(0, card.quantity);
    if (qty === 0) continue;
    const unitCents = Math.max(0, card.marketValueCents);
    const totalCents = unitCents * qty;
    grandTotalCents += totalCents;

    const defIndex = PRICE_TIER_DEFS.findIndex(
      (def) => unitCents >= def.min && unitCents < def.max
    );
    const bucket = buckets[defIndex === -1 ? buckets.length - 1 : defIndex];
    bucket.cardCount += 1;
    bucket.totalQuantity += qty;
    bucket.totalValueCents += totalCents;
  }

  if (grandTotalCents > 0) {
    for (const bucket of buckets) {
      bucket.sharePercent = Math.round((bucket.totalValueCents / grandTotalCents) * 100);
    }
  }

  return buckets;
}
