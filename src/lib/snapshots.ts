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
 * Returns the latest snapshot at or before `cutoffMs`, falling back to the earliest snapshot.
 */
export function findBaselineSnapshot<T extends { recordedAt: number }>(
  snapshots: readonly T[],
  cutoffMs: number
): { sorted: T[]; baseline: T } | null {
  if (snapshots.length === 0) return null;
  const sorted = [...snapshots].sort((a, b) => a.recordedAt - b.recordedAt);
  let baseline = sorted[0];
  for (const snap of sorted) {
    if (snap.recordedAt <= cutoffMs) {
      baseline = snap;
    } else {
      break;
    }
  }
  return { sorted, baseline };
}

/**
 * Fetches only snapshots recorded at or after `sinceMs`, ordered oldest-first.
 */
export function getSnapshotsSince(
  db: WaxlyDb,
  sinceMs: number,
  cardIds?: readonly string[]
): TickerSnapshotInput[] {
  if (cardIds && cardIds.length === 0) return [];
  if (!cardIds) {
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

  const out: TickerSnapshotInput[] = [];
  const CHUNK_SIZE = 500;
  for (let i = 0; i < cardIds.length; i += CHUNK_SIZE) {
    const chunk = cardIds.slice(i, i + CHUNK_SIZE);
    const rows = db
      .select({
        cardId: priceSnapshots.cardId,
        marketValueCents: priceSnapshots.marketValueCents,
        recordedAt: priceSnapshots.recordedAt,
      })
      .from(priceSnapshots)
      .where(and(gte(priceSnapshots.recordedAt, sinceMs), inArray(priceSnapshots.cardId, chunk)))
      .orderBy(asc(priceSnapshots.recordedAt))
      .all();
    out.push(...rows);
  }
  return out.sort((a, b) => a.recordedAt - b.recordedAt);
}

/**
 * Fetches snapshots recorded within the trailing `days` window, ordered oldest-first.
 */
export function getRecentSnapshotsDays(
  db: WaxlyDb,
  days = 30,
  nowMs: number = Date.now(),
  cardIds?: readonly string[]
): TickerSnapshotInput[] {
  return getSnapshotsSince(db, nowMs - days * ONE_DAY_MS, cardIds);
}

/**
 * Fetches snapshots needed for the 24h ticker without scanning multi-year history:
 * all snapshots within the trailing 24h window plus each active card's latest
 * pre-window baseline snapshot.
 */
export function getRecentSnapshotsForTicker(
  db: WaxlyDb,
  nowMs: number = Date.now(),
  cardIds?: readonly string[]
): TickerSnapshotInput[] {
  const cutoff = nowMs - ONE_DAY_MS;
  const inWindow = getSnapshotsSince(db, cutoff, cardIds);
  if (inWindow.length === 0) return [];

  const activeCardIds = Array.from(new Set(inWindow.map((s) => s.cardId)));
  const baselines: TickerSnapshotInput[] = [];
  const CHUNK_SIZE = 500;
  for (let i = 0; i < activeCardIds.length; i += CHUNK_SIZE) {
    const chunk = activeCardIds.slice(i, i + CHUNK_SIZE);
    const rows = db
      .select({
        cardId: priceSnapshots.cardId,
        marketValueCents: priceSnapshots.marketValueCents,
        recordedAt: sql<number>`MAX(${priceSnapshots.recordedAt})`,
      })
      .from(priceSnapshots)
      .where(and(lt(priceSnapshots.recordedAt, cutoff), inArray(priceSnapshots.cardId, chunk)))
      .groupBy(priceSnapshots.cardId)
      .all();
    baselines.push(...rows);
  }

  return [...baselines, ...inWindow].sort((a, b) => a.recordedAt - b.recordedAt);
}

/**
 * Computes All-Time High (ATH) info per card using a single SQL `MAX` aggregation
 * instead of loading full snapshot history into memory.
 */
export function getCardAthMapFromDb(
  db: WaxlyDb,
  cardRows: Array<{ id: string; marketValueCents: number; athCents?: number }>
): Record<string, CardAthInfo> {
  const missingIds: string[] = [];
  const athByCardId: Record<string, CardAthInfo> = {};

  for (const card of cardRows) {
    if (typeof card.athCents === "number" && card.athCents > 0) {
      const ath = calculateCardAth(card.marketValueCents, [{ marketValueCents: card.athCents }]);
      if (ath) athByCardId[card.id] = ath;
    } else {
      missingIds.push(card.id);
    }
  }

  if (missingIds.length === 0) {
    return athByCardId;
  }

  const maxByCardId = new Map<string, number>();
  const CHUNK_SIZE = 500;
  for (let i = 0; i < missingIds.length; i += CHUNK_SIZE) {
    const chunk = missingIds.slice(i, i + CHUNK_SIZE);
    const maxRows = db
      .select({
        cardId: priceSnapshots.cardId,
        maxCents: max(priceSnapshots.marketValueCents),
      })
      .from(priceSnapshots)
      .where(inArray(priceSnapshots.cardId, chunk))
      .groupBy(priceSnapshots.cardId)
      .all();

    for (const row of maxRows) {
      if (typeof row.maxCents === "number" && row.maxCents > 0) {
        maxByCardId.set(row.cardId, row.maxCents);
      }
    }
  }

  for (const card of cardRows) {
    if (athByCardId[card.id]) continue;
    const peak = maxByCardId.get(card.id);
    const ath = calculateCardAth(
      card.marketValueCents,
      peak ? [{ marketValueCents: peak }] : []
    );
    if (ath) athByCardId[card.id] = ath;
  }

  return athByCardId;
}
