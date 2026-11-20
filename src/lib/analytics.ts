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
  const snapsByCard = new Map<string, MoverSnapshotInput[]>();

  for (const snap of snapshots) {
    const arr = snapsByCard.get(snap.cardId);
    if (arr) arr.push(snap);
    else snapsByCard.set(snap.cardId, [snap]);
  }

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
    const deltaCents = currentCents - previousCents;
    if (deltaCents === 0) continue;

    const deltaPercent =
      previousCents > 0
        ? Number(((deltaCents / previousCents) * 100).toFixed(2))
        : null;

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

export interface BinderRoiCardInput {
  collectionId: string | null;
  quantity: number;
  costBasisCents: number;
  marketValueCents: number;
}

export interface BinderRoiCollectionInput {
  id: string;
  name: string;
}

export interface BinderRoiItem {
  collectionId: string | null;
  name: string;
  cardCount: number;
  totalQuantity: number;
  costBasisCents: number;
  marketValueCents: number;
  gainLossCents: number;
  roiPercent: number | null;
}

export function calculateBinderRoi(
  cards: BinderRoiCardInput[],
  collections: BinderRoiCollectionInput[]
): BinderRoiItem[] {
  const namesById = new Map<string, string>();
  for (const col of collections) {
    namesById.set(col.id, col.name);
  }

  const buckets = new Map<
    string,
    {
      collectionId: string | null;
      name: string;
      cardCount: number;
      totalQuantity: number;
      costBasisCents: number;
      marketValueCents: number;
    }
  >();

  for (const card of cards) {
    const key = card.collectionId ?? "__unassigned__";
    const existing = buckets.get(key) ?? {
      collectionId: card.collectionId,
      name: card.collectionId
        ? namesById.get(card.collectionId) ?? "Unknown Binder"
        : "Unassigned",
      cardCount: 0,
      totalQuantity: 0,
      costBasisCents: 0,
      marketValueCents: 0,
    };

    const qty = Math.max(0, card.quantity);
    existing.cardCount += 1;
    existing.totalQuantity += qty;
    existing.costBasisCents += card.costBasisCents * qty;
    existing.marketValueCents += card.marketValueCents * qty;
    buckets.set(key, existing);
  }

  return Array.from(buckets.values())
    .map((b) => {
      const gainLossCents = b.marketValueCents - b.costBasisCents;
      const roiPercent =
        b.costBasisCents > 0
          ? Number(((gainLossCents / b.costBasisCents) * 100).toFixed(2))
          : null;
      return { ...b, gainLossCents, roiPercent };
    })
    .sort((a, b) => b.marketValueCents - a.marketValueCents);
}
