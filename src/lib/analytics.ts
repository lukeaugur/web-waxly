import { groupSnapshotsByCard } from "./snapshots";

export interface MoverCardInput {
  id: string;
  name: string;
  setName: string;
  marketValueCents: number;
}

export interface MoverSnapshotInput {
  cardId: string;
  marketValueCents: number;
  recordedAt: number;
}

export interface CardMover {
  cardId: string;
  name: string;
  setName: string;
  previousCents: number;
  currentCents: number;
  deltaCents: number;
  deltaPercent: number | null;
}

export interface TopMoversResult {
  gainers: CardMover[];
  losers: CardMover[];
}

export function calculateTopMovers(
  cards: MoverCardInput[],
  snapshots: MoverSnapshotInput[],
  windowDays = 30,
  nowMs: number = Date.now()
): TopMoversResult {
  const cutoff = nowMs - windowDays * 86_400_000;
  const snapsByCard = groupSnapshotsByCard(snapshots);

  const movers: CardMover[] = [];

  for (const card of cards) {
    const list = snapsByCard.get(card.id);
    if (!list || list.length < 2) continue;

    const sorted = [...list].sort((a, b) => a.recordedAt - b.recordedAt);
    const currentCents = card.marketValueCents || sorted[sorted.length - 1].marketValueCents;

    // Baseline is the latest snapshot at or before cutoff, or earliest snapshot in window
    const beforeOrAtCutoff = sorted.filter((s) => s.recordedAt <= cutoff);
    const baselineSnap =
      beforeOrAtCutoff.length > 0
        ? beforeOrAtCutoff[beforeOrAtCutoff.length - 1]
        : sorted[0];

    const previousCents = baselineSnap.marketValueCents;
    if (previousCents <= 0) continue;
    const deltaCents = currentCents - previousCents;
    if (deltaCents === 0) continue;

    const deltaPercent = Number(((deltaCents / previousCents) * 100).toFixed(2));

    movers.push({
      cardId: card.id,
      name: card.name,
      setName: card.setName,
      previousCents,
      currentCents,
      deltaCents,
      deltaPercent,
    });
  }

  const gainers = movers
    .filter((m) => m.deltaCents > 0)
    .sort((a, b) => b.deltaCents - a.deltaCents)
    .slice(0, 5);

  const losers = movers
    .filter((m) => m.deltaCents < 0)
    .sort((a, b) => a.deltaCents - b.deltaCents)
    .slice(0, 5);

  return { gainers, losers };
}
