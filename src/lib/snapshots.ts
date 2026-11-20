/**
 * Groups card price snapshots by `cardId` in a single pass.
 */
export function groupSnapshotsByCard<T extends { cardId: string }>(
  snapshots: readonly T[]
): Map<string, T[]> {
  const byCard = new Map<string, T[]>();
  for (const snap of snapshots) {
    const existing = byCard.get(snap.cardId);
    if (existing) existing.push(snap);
    else byCard.set(snap.cardId, [snap]);
  }
  return byCard;
}
