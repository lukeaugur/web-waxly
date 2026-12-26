import { calculatePercentChange } from "./portfolio";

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

export interface BuildPriceTickerOptions {
  limitPerSide?: number;
  windowMs?: number;
  nowMs?: number;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes the day's Top Gainers and Top Losers (up to `limitPerSide` each,
 * default 10) from card price snapshots within the trailing 24-hour window.
 */
export function buildPriceTickerItems(
  cards: TickerCardInput[],
  snapshots: TickerSnapshotInput[],
  options: BuildPriceTickerOptions = {}
): PriceTickerItem[] {
  const {
    limitPerSide = 10,
    windowMs = ONE_DAY_MS,
    nowMs = Date.now(),
  } = options;
  const cutoff = nowMs - windowMs;

  const cardById = new Map<string, TickerCardInput>();
  for (const c of cards) cardById.set(c.id, c);

  const snapsByCard = new Map<string, TickerSnapshotInput[]>();
  for (const s of snapshots) {
    if (!cardById.has(s.cardId) || s.recordedAt > nowMs) continue;
    const arr = snapsByCard.get(s.cardId);
    if (arr) arr.push(s);
    else snapsByCard.set(s.cardId, [s]);
  }

  const gainers: PriceTickerItem[] = [];
  const losers: PriceTickerItem[] = [];

  for (const [cardId, list] of snapsByCard.entries()) {
    const sorted = [...list].sort((a, b) => a.recordedAt - b.recordedAt);
    const latest = sorted[sorted.length - 1];
    // Only include cards with activity within the daily window
    if (!latest || latest.recordedAt < cutoff) continue;

    // Baseline is the latest snapshot before the 24h window, or the earliest in-window snapshot
    const priorBeforeWindow = [...sorted]
      .reverse()
      .find((s) => s.recordedAt < cutoff);
    const baseline = priorBeforeWindow ?? sorted[0];
    if (!baseline || baseline === latest) continue;

    const currentCents = latest.marketValueCents;
    const deltaCents = currentCents - baseline.marketValueCents;
    if (deltaCents === 0) continue;

    const deltaPercent = calculatePercentChange(deltaCents, baseline.marketValueCents, 1);

    const item: PriceTickerItem = {
      cardId,
      name: cardById.get(cardId)!.name,
      currentCents,
      deltaCents,
      deltaPercent,
      recordedAt: latest.recordedAt,
    };

    if (deltaCents > 0) gainers.push(item);
    else losers.push(item);
  }

  gainers.sort((a, b) => {
    if (a.deltaPercent === null && b.deltaPercent === null) return b.deltaCents - a.deltaCents;
    if (a.deltaPercent === null) return 1;
    if (b.deltaPercent === null) return -1;
    const pctDiff = b.deltaPercent - a.deltaPercent;
    return pctDiff !== 0 ? pctDiff : b.deltaCents - a.deltaCents;
  });

  losers.sort((a, b) => {
    if (a.deltaPercent === null && b.deltaPercent === null) return a.deltaCents - b.deltaCents;
    if (a.deltaPercent === null) return 1;
    if (b.deltaPercent === null) return -1;
    const pctDiff = a.deltaPercent - b.deltaPercent;
    return pctDiff !== 0 ? pctDiff : a.deltaCents - b.deltaCents;
  });

  return [
    ...gainers.slice(0, limitPerSide),
    ...losers.slice(0, limitPerSide),
  ];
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
