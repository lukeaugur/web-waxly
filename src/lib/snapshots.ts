import { and, asc, gte, inArray, lt, max, sql } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { priceSnapshots } from "@/db/schema";
import { calculateCardAth, type CardAthInfo, type TickerSnapshotInput } from "./tickerAndAth";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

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

/**
 * Fetches only snapshots recorded at or after `sinceMs`, ordered oldest-first.
 */
export function getSnapshotsSince(
  db: WaxlyDb,
  sinceMs: number
): TickerSnapshotInput[] {
  return db
    .select({
      cardId: priceSnapshots.cardId,
      marketValueCents: priceSnapshots.marketValueCents,
      recordedAt: priceSnapshots.recordedAt,
    })
    .from(priceSnapshots)
    .where(gte(priceSnapshots.recordedAt, sinceMs))
    .orderBy(asc(priceSnapshots.recordedAt))
    .all();
}

/**
 * Fetches snapshots recorded within the trailing `days` window, ordered oldest-first.
 */
export function getRecentSnapshotsDays(
  db: WaxlyDb,
  days = 30,
  nowMs: number = Date.now()
): TickerSnapshotInput[] {
  return getSnapshotsSince(db, nowMs - days * ONE_DAY_MS);
}

/**
 * Fetches snapshots needed for the 24h ticker without scanning multi-year history:
 * all snapshots within the trailing 24h window plus each active card's latest
 * pre-window baseline snapshot.
 */
export function getRecentSnapshotsForTicker(
  db: WaxlyDb,
  nowMs: number = Date.now()
): TickerSnapshotInput[] {
  const cutoff = nowMs - ONE_DAY_MS;
  const inWindow = getSnapshotsSince(db, cutoff);
  if (inWindow.length === 0) return [];

  const activeCardIds = Array.from(new Set(inWindow.map((s) => s.cardId)));
  const baselines = db
    .select({
      cardId: priceSnapshots.cardId,
      marketValueCents: priceSnapshots.marketValueCents,
      recordedAt: sql<number>`MAX(${priceSnapshots.recordedAt})`,
    })
    .from(priceSnapshots)
    .where(
      and(
        lt(priceSnapshots.recordedAt, cutoff),
        inArray(priceSnapshots.cardId, activeCardIds)
      )
    )
    .groupBy(priceSnapshots.cardId)
    .all();

  return [...baselines, ...inWindow].sort((a, b) => a.recordedAt - b.recordedAt);
}

/**
 * Computes All-Time High (ATH) info per card using a single SQL `MAX` aggregation
 * instead of loading full snapshot history into memory.
 */
export function getCardAthMapFromDb(
  db: WaxlyDb,
  cardRows: Array<{ id: string; marketValueCents: number }>
): Record<string, CardAthInfo> {
  const maxRows = db
    .select({
      cardId: priceSnapshots.cardId,
      maxCents: max(priceSnapshots.marketValueCents),
    })
    .from(priceSnapshots)
    .groupBy(priceSnapshots.cardId)
    .all();

  const maxByCardId = new Map<string, number>();
  for (const row of maxRows) {
    if (typeof row.maxCents === "number" && row.maxCents > 0) {
      maxByCardId.set(row.cardId, row.maxCents);
    }
  }

  const athByCardId: Record<string, CardAthInfo> = {};
  for (const card of cardRows) {
    const peak = maxByCardId.get(card.id);
    const ath = calculateCardAth(
      card.marketValueCents,
      peak ? [{ marketValueCents: peak }] : []
    );
    if (ath) athByCardId[card.id] = ath;
  }

  return athByCardId;
}
