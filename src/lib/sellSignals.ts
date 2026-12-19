import { calculatePercentChange } from "./portfolio";
import { findBaselineSnapshot, groupSnapshotsByCard } from "./snapshots";

export interface SellSignalCardInput {
  id: string;
  name: string;
  setName: string;
  quantity: number;
  costBasisCents: number;
  marketValueCents: number;
}

export interface SellSignalSnapshotInput {
  cardId: string;
  marketValueCents: number;
  recordedAt: number;
}

export interface SellSignal {
  cardId: string;
  name: string;
  setName: string;
  marketValueCents: number;
  totalGainCents: number;
  spikePercent?: number | null;
  reasons: string[];
}

export function detectSellSignals(
  cards: SellSignalCardInput[],
  snapshots: SellSignalSnapshotInput[],
  options: {
    min7dSpikePercent?: number;
    minCostMultiple?: number;
    includeCostMultiple?: boolean;
    limit?: number;
  } = {},
  nowMs: number = Date.now()
): SellSignal[] {
  const minSpikePct = options.min7dSpikePercent ?? 25;
  const minMultiple = options.minCostMultiple ?? 2;
  const includeCostMultiple = options.includeCostMultiple ?? true;
  const sevenDaysAgo = nowMs - 7 * 86_400_000;

  const snapsByCard = groupSnapshotsByCard(snapshots);

  const signals: SellSignal[] = [];

  for (const card of cards) {
    if (card.marketValueCents <= 0) continue;
    const reasons: string[] = [];
    let spikePercent: number | null = null;

    if (
      includeCostMultiple &&
      card.costBasisCents > 0 &&
      card.marketValueCents >= card.costBasisCents * minMultiple
    ) {
      const multiple = (card.marketValueCents / card.costBasisCents).toFixed(1);
      reasons.push(`${multiple}× cost basis`);
    }

    const list = snapsByCard.get(card.id);
    if (list && list.length >= 2) {
      const resolved = findBaselineSnapshot(list, sevenDaysAgo);
      const baseline = resolved?.baseline;
      if (baseline && baseline.marketValueCents > 0) {
        const pct = calculatePercentChange(
          card.marketValueCents - baseline.marketValueCents,
          baseline.marketValueCents,
          0
        );
        if (pct !== null && pct >= minSpikePct) {
          spikePercent = pct;
          reasons.push(`+${pct}% 7D spike`);
        }
      }
    }

    if (reasons.length > 0) {
      signals.push({
        cardId: card.id,
        name: card.name,
        setName: card.setName,
        marketValueCents: card.marketValueCents,
        totalGainCents:
          (card.marketValueCents - card.costBasisCents) * Math.max(0, card.quantity),
        spikePercent,
        reasons,
      });
    }
  }

  const sorted = signals.sort((a, b) => b.totalGainCents - a.totalGainCents);
  return options.limit === undefined ? sorted.slice(0, 6) : sorted.slice(0, options.limit);
}
