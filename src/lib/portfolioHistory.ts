import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, portfolioDailySnapshots, priceSnapshots } from "@/db/schema";

export interface SnapshotInput {
  cardId: string;
  marketValueCents: number;
  recordedAt: number;
}

export interface CardHistoryInput {
  id: string;
  quantity: number;
  costBasisCents: number;
  marketValueCents: number;
}

export interface PortfolioHistoryPoint {
  date: string; // YYYY-MM-DD (UTC)
  timestamp: number; // UTC midnight ms for the date
  marketValueCents: number;
  costBasisCents: number;
  cardCount: number;
}

export type HistoryRange = "7d" | "30d" | "90d" | "all";

const DAY_MS = 86_400_000;

export function toUtcDateKey(timestampMs: number): string {
  return new Date(timestampMs).toISOString().slice(0, 10);
}

function utcDateKeyToMs(dateKey: string): number {
  return Date.parse(`${dateKey}T00:00:00.000Z`);
}

/**
 * Aggregates per-card price_snapshots into a daily portfolio market-value time series
 * using last-observation-carried-forward (LOCF) per card.
 */
export function buildPortfolioHistory(
  cards: CardHistoryInput[],
  snapshots: SnapshotInput[],
  nowMs: number = Date.now()
): PortfolioHistoryPoint[] {
  if (cards.length === 0) return [];

  const cardMap = new Map<string, CardHistoryInput>();
  for (const card of cards) {
    cardMap.set(card.id, card);
  }

  const sortedSnapshots = snapshots
    .filter((s) => cardMap.has(s.cardId))
    .sort((a, b) => a.recordedAt - b.recordedAt);

  // Group latest snapshot per card within each UTC calendar day
  const dayBuckets = new Map<string, Map<string, number>>();
  for (const snap of sortedSnapshots) {
    const day = toUtcDateKey(snap.recordedAt);
    let bucket = dayBuckets.get(day);
    if (!bucket) {
      bucket = new Map<string, number>();
      dayBuckets.set(day, bucket);
    }
    bucket.set(snap.cardId, snap.marketValueCents);
  }

  const sortedDays = Array.from(dayBuckets.keys()).sort();
  const latestCardValues = new Map<string, number>();
  const points: PortfolioHistoryPoint[] = [];
  let runningMarketValueCents = 0;
  let runningCostBasisCents = 0;

  for (const day of sortedDays) {
    const bucket = dayBuckets.get(day)!;
    for (const [cardId, valueCents] of bucket.entries()) {
      const card = cardMap.get(cardId);
      if (!card) continue;
      const qty = Math.max(0, card.quantity);
      const prevValue = latestCardValues.get(cardId);
      if (prevValue === undefined) {
        runningMarketValueCents += valueCents * qty;
        runningCostBasisCents += card.costBasisCents * qty;
      } else {
        runningMarketValueCents += (valueCents - prevValue) * qty;
      }
      latestCardValues.set(cardId, valueCents);
    }

    points.push({
      date: day,
      timestamp: utcDateKeyToMs(day),
      marketValueCents: runningMarketValueCents,
      costBasisCents: runningCostBasisCents,
      cardCount: latestCardValues.size,
    });
  }

  // Ensure today's current portfolio valuation is represented if any card lacks snapshots
  // or if no snapshot was recorded today yet.
  const todayKey = toUtcDateKey(nowMs);
  const currentTotalMarket = cards.reduce(
    (sum, c) => sum + c.marketValueCents * Math.max(0, c.quantity),
    0
  );
  const currentTotalCost = cards.reduce(
    (sum, c) => sum + c.costBasisCents * Math.max(0, c.quantity),
    0
  );

  if (points.length === 0) {
    points.push({
      date: todayKey,
      timestamp: utcDateKeyToMs(todayKey),
      marketValueCents: currentTotalMarket,
      costBasisCents: currentTotalCost,
      cardCount: cards.length,
    });
  } else {
    const last = points[points.length - 1];
    if (last.date !== todayKey && last.marketValueCents !== currentTotalMarket) {
      points.push({
        date: todayKey,
        timestamp: utcDateKeyToMs(todayKey),
        marketValueCents: currentTotalMarket,
        costBasisCents: currentTotalCost,
        cardCount: cards.length,
      });
    }
  }

  return points;
}

export function filterPortfolioHistoryByRange(
  points: PortfolioHistoryPoint[],
  range: HistoryRange,
  nowMs: number = Date.now()
): PortfolioHistoryPoint[] {
  if (range === "all" || points.length <= 1) return points;

  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const cutoff = utcDateKeyToMs(toUtcDateKey(nowMs)) - days * DAY_MS;
  const inRange = points.filter((p) => p.timestamp >= cutoff);

  if (inRange.length === 0) {
    return points.slice(-1);
  }
  return inRange;
}

/**
 * Computes today's aggregate portfolio totals directly in SQL and upserts
 * today's row in `portfolio_daily_snapshots`.
 */
export function upsertTodayPortfolioSnapshot(
  db: WaxlyDb,
  nowMs: number = Date.now(),
  userId?: string
): PortfolioHistoryPoint {
  const aggBase = db
    .select({
      marketValueCents: sql<number>`COALESCE(SUM(CASE WHEN ${cards.status} != 'sold' THEN ${cards.marketValueCents} * MAX(0, ${cards.quantity}) ELSE 0 END), 0)`,
      costBasisCents: sql<number>`COALESCE(SUM(CASE WHEN ${cards.status} != 'sold' THEN ${cards.costBasisCents} * MAX(0, ${cards.quantity}) ELSE 0 END), 0)`,
      cardCount: sql<number>`COALESCE(SUM(CASE WHEN ${cards.status} != 'sold' THEN 1 ELSE 0 END), 0)`,
    })
    .from(cards);
  const agg =
    (userId ? aggBase.where(eq(cards.userId, userId)) : aggBase).get() ?? {
      marketValueCents: 0,
      costBasisCents: 0,
      cardCount: 0,
    };

  const todayKey = toUtcDateKey(nowMs);
  const point: PortfolioHistoryPoint = {
    date: todayKey,
    timestamp: utcDateKeyToMs(todayKey),
    marketValueCents: Number(agg.marketValueCents) || 0,
    costBasisCents: Number(agg.costBasisCents) || 0,
    cardCount: Number(agg.cardCount) || 0,
  };

  if (point.cardCount > 0) {
    db.insert(portfolioDailySnapshots)
      .values({
        userId: userId ?? "",
        ...point,
        updatedAt: nowMs,
      })
      .onConflictDoUpdate({
        target: [portfolioDailySnapshots.userId, portfolioDailySnapshots.date],
        set: {
          marketValueCents: point.marketValueCents,
          costBasisCents: point.costBasisCents,
          cardCount: point.cardCount,
          updatedAt: nowMs,
        },
      })
      .run();
  } else {
    db.delete(portfolioDailySnapshots)
      .where(
        and(
          eq(portfolioDailySnapshots.userId, userId ?? ""),
          eq(portfolioDailySnapshots.date, todayKey)
        )
      )
      .run();
  }

  return point;
}

/**
 * Reads materialized daily snapshots from `portfolio_daily_snapshots` without
 * scanning `price_snapshots`. On first run for an existing vault, backfills
 * historical days once from `price_snapshots`.
 */
export function getOrBackfillPortfolioHistory(
  db: WaxlyDb,
  nowMs: number = Date.now(),
  userId?: string
): PortfolioHistoryPoint[] {
  const existingBase = db
    .select({
      date: portfolioDailySnapshots.date,
      timestamp: portfolioDailySnapshots.timestamp,
      marketValueCents: portfolioDailySnapshots.marketValueCents,
      costBasisCents: portfolioDailySnapshots.costBasisCents,
      cardCount: portfolioDailySnapshots.cardCount,
    })
    .from(portfolioDailySnapshots);
  const existing = (
    userId ? existingBase.where(eq(portfolioDailySnapshots.userId, userId)) : existingBase
  )
    .orderBy(asc(portfolioDailySnapshots.date))
    .all();

  if (existing.length === 0) {
    const statusFilter = sql`${cards.status} != 'sold'`;
    const allCards = db
      .select({
        id: cards.id,
        quantity: cards.quantity,
        costBasisCents: cards.costBasisCents,
        marketValueCents: cards.marketValueCents,
      })
      .from(cards)
      .where(userId ? and(eq(cards.userId, userId), statusFilter) : statusFilter)
      .all();

    if (allCards.length === 0) return [];

    const cardIds = allCards.map((c) => c.id);
    const allSnapshots: Array<{
      cardId: string;
      marketValueCents: number;
      recordedAt: number;
    }> = [];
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
        .where(inArray(priceSnapshots.cardId, chunk))
        .orderBy(asc(priceSnapshots.recordedAt))
        .all();
      allSnapshots.push(...rows);
    }
    allSnapshots.sort((a, b) => a.recordedAt - b.recordedAt);

    const backfilled = buildPortfolioHistory(allCards, allSnapshots, nowMs);
    if (backfilled.length > 0) {
      db.transaction((tx) => {
        for (const pt of backfilled) {
          tx.insert(portfolioDailySnapshots)
            .values({ userId: userId ?? "", ...pt, updatedAt: nowMs })
            .onConflictDoNothing()
            .run();
        }
      });
    }
    return backfilled;
  }

  const todayPoint = upsertTodayPortfolioSnapshot(db, nowMs, userId);
  if (todayPoint.cardCount === 0) {
    if (existing.length > 0) {
      db.delete(portfolioDailySnapshots)
        .where(eq(portfolioDailySnapshots.userId, userId ?? ""))
        .run();
    }
    return [];
  }

  const withoutToday = existing.filter((p) => p.date !== todayPoint.date);
  return [...withoutToday, todayPoint];
}
