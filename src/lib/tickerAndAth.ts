export interface TickerCardInput {
  id: string;
  name: string;
  marketValueCents: number;
}

export interface TickerSnapshotInput {
  cardId: string;
  marketValueCents: number;
  recordedAt: number;
}

export interface PriceTickerItem {
  cardId: string;
  name: string;
  currentCents: number;
  deltaCents: number;
  deltaPercent: number | null;
  recordedAt: number;
}

export function buildPriceTickerItems(
  cards: TickerCardInput[],
  snapshots: TickerSnapshotInput[],
  limit = 15
): PriceTickerItem[] {
  const cardById = new Map<string, TickerCardInput>();
  for (const c of cards) cardById.set(c.id, c);

  const snapsByCard = new Map<string, TickerSnapshotInput[]>();
  for (const s of snapshots) {
    if (!cardById.has(s.cardId)) continue;
    const arr = snapsByCard.get(s.cardId);
    if (arr) arr.push(s);
    else snapsByCard.set(s.cardId, [s]);
  }

  const items: PriceTickerItem[] = [];

  for (const [cardId, list] of snapsByCard.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.recordedAt - b.recordedAt);
    const latest = sorted[sorted.length - 1];
    const previous = sorted[sorted.length - 2];

    const currentCents = latest.marketValueCents;
    const deltaCents = currentCents - previous.marketValueCents;
    if (deltaCents === 0) continue;

    const deltaPercent =
      previous.marketValueCents > 0
        ? Number(((deltaCents / previous.marketValueCents) * 100).toFixed(1))
        : null;

    items.push({
      cardId,
      name: cardById.get(cardId)!.name,
      currentCents,
      deltaCents,
      deltaPercent,
      recordedAt: latest.recordedAt,
    });
  }

  return items.sort((a, b) => b.recordedAt - a.recordedAt).slice(0, limit);
}

export interface CardAthInfo {
  athCents: number;
  offPeakPercent: number; // 0 when at ATH, negative e.g. -20 when below peak
  atAth: boolean;
}

export function calculateCardAth(
  currentCents: number,
  snapshots: Array<{ marketValueCents: number }>
): CardAthInfo | null {
  const allValues = [
    currentCents,
    ...snapshots.map((s) => s.marketValueCents),
  ].filter((v) => v > 0);

  if (allValues.length === 0) return null;

  const athCents = Math.max(...allValues);
  if (athCents <= 0) return null;

  const atAth = currentCents >= athCents && currentCents > 0;
  const offPeakPercent = atAth
    ? 0
    : Number((((currentCents - athCents) / athCents) * 100).toFixed(1));

  return { athCents, offPeakPercent, atAth };
}
