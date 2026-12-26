import { calculateTopMovers, type CardMover, type MoverCardInput, type MoverSnapshotInput } from "./analytics";
import type { PortfolioHistoryPoint } from "./portfolioHistory";
import { BUY_THESIS_LABELS, type BuyThesis } from "./validation";

export interface WeeklyVaultDigest {
  weekKey: string;
  sevenDayDeltaCents: number;
  sevenDayDeltaPercent: number | null;
  topGainer: CardMover | null;
  topLoser: CardMover | null;
  sellSignalsCount: number;
  staleSyncCount: number;
}

export function getIsoWeekKey(nowMs: number = Date.now()): string {
  const date = new Date(nowMs);
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function buildWeeklyDigest(params: {
  history: PortfolioHistoryPoint[];
  cards: MoverCardInput[];
  snapshots: MoverSnapshotInput[];
  sellSignalsCount: number;
  staleSyncCount: number;
  nowMs?: number;
}): WeeklyVaultDigest {
  const nowMs = params.nowMs ?? Date.now();
  const weekKey = getIsoWeekKey(nowMs);
  const sevenDaysAgo = nowMs - 7 * 86_400_000;

  let sevenDayDeltaCents = 0;
  let sevenDayDeltaPercent: number | null = null;

  if (params.history.length >= 2) {
    const latest = params.history[params.history.length - 1];
    const before7d = params.history.filter((p) => p.timestamp <= sevenDaysAgo);
    const baseline =
      before7d.length > 0 ? before7d[before7d.length - 1] : params.history[0];
    sevenDayDeltaCents = latest.marketValueCents - baseline.marketValueCents;
    if (baseline.marketValueCents > 0) {
      sevenDayDeltaPercent = Number(
        ((sevenDayDeltaCents / baseline.marketValueCents) * 100).toFixed(2)
      );
    }
  }

  const movers = calculateTopMovers(params.cards, params.snapshots, 7, nowMs);

  return {
    weekKey,
    sevenDayDeltaCents,
    sevenDayDeltaPercent,
    topGainer: movers.gainers[0] ?? null,
    topLoser: movers.losers[0] ?? null,
    sellSignalsCount: params.sellSignalsCount,
    staleSyncCount: params.staleSyncCount,
  };
}

export interface ThesisSaleInput {
  buyThesis: string;
  quantity: number;
  costBasisCents: number;
  salePriceCents: number;
  feesCents?: number | null;
  shippingCents?: number | null;
}

export interface ThesisRoiItem {
  thesis: string;
  label: string;
  count: number;
  proceedsCents: number;
  costBasisCents: number;
  realizedGainLossCents: number;
  roiPercent: number | null;
}

export function calculateThesisRoi(sales: ThesisSaleInput[]): ThesisRoiItem[] {
  const buckets = new Map<
    string,
    { count: number; proceedsCents: number; costBasisCents: number; feesAndShipCents: number }
  >();

  for (const s of sales) {
    const key = s.buyThesis.trim();
    if (!key) continue;
    const qty = Math.max(0, s.quantity);
    const existing = buckets.get(key) ?? {
      count: 0,
      proceedsCents: 0,
      costBasisCents: 0,
      feesAndShipCents: 0,
    };
    existing.count += qty;
    existing.proceedsCents += s.salePriceCents * qty;
    existing.costBasisCents += s.costBasisCents * qty;
    existing.feesAndShipCents += Math.max(0, s.feesCents ?? 0) + Math.max(0, s.shippingCents ?? 0);
    buckets.set(key, existing);
  }

  return Array.from(buckets.entries())
    .map(([thesis, b]) => {
      const realizedGainLossCents = b.proceedsCents - b.feesAndShipCents - b.costBasisCents;
      const roiPercent =
        b.costBasisCents > 0
          ? Number(((realizedGainLossCents / b.costBasisCents) * 100).toFixed(1))
          : null;
      const label =
        BUY_THESIS_LABELS[thesis as BuyThesis] ?? thesis;
      return {
        thesis,
        label,
        count: b.count,
        proceedsCents: b.proceedsCents,
        costBasisCents: b.costBasisCents,
        realizedGainLossCents,
        roiPercent,
      };
    })
    .sort((a, b) => b.realizedGainLossCents - a.realizedGainLossCents);
}
