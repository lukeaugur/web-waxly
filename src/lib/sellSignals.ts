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
  reasons: string[];
}

export function detectSellSignals(
  cards: SellSignalCardInput[],
  snapshots: SellSignalSnapshotInput[],
  options: { min7dSpikePercent?: number; minCostMultiple?: number } = {},
  nowMs: number = Date.now()
): SellSignal[] {
  const minSpikePct = options.min7dSpikePercent ?? 25;
  const minMultiple = options.minCostMultiple ?? 2;
  const sevenDaysAgo = nowMs - 7 * 86_400_000;

  const snapsByCard = new Map<string, SellSignalSnapshotInput[]>();
  for (const s of snapshots) {
    const arr = snapsByCard.get(s.cardId);
    if (arr) arr.push(s);
    else snapsByCard.set(s.cardId, [s]);
  }

  const signals: SellSignal[] = [];

  for (const card of cards) {
    if (card.marketValueCents <= 0) continue;
    const reasons: string[] = [];

    if (
      card.costBasisCents > 0 &&
      card.marketValueCents >= card.costBasisCents * minMultiple
    ) {
      const multiple = (card.marketValueCents / card.costBasisCents).toFixed(1);
      reasons.push(`${multiple}× cost basis`);
    }

    const list = snapsByCard.get(card.id);
    if (list && list.length >= 2) {
      const sorted = [...list].sort((a, b) => a.recordedAt - b.recordedAt);
      const before7d = sorted.filter((s) => s.recordedAt <= sevenDaysAgo);
      const baseline =
        before7d.length > 0 ? before7d[before7d.length - 1] : sorted[0];
      if (baseline.marketValueCents > 0) {
        const pct =
          ((card.marketValueCents - baseline.marketValueCents) /
            baseline.marketValueCents) *
          100;
        if (pct >= minSpikePct) {
          reasons.push(`+${Math.round(pct)}% 7D spike`);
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
          (card.marketValueCents - card.costBasisCents) * Math.max(1, card.quantity),
        reasons,
      });
    }
  }

  return signals.sort((a, b) => b.totalGainCents - a.totalGainCents).slice(0, 6);
}
