import crypto from "node:crypto";
import { and, desc, eq, inArray, lt, lte } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, priceSnapshots } from "@/db/schema";
import type { NormalizedValuation } from "./normalize";

const DAY_MS = 24 * 60 * 60 * 1000;
const NINETY_DAYS_MS = 90 * DAY_MS;
const TWO_YEARS_MS = 730 * DAY_MS;

function getIsoWeekKey(tsMs: number): string {
  const d = new Date(tsMs);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getMonthKey(tsMs: number): string {
  const d = new Date(tsMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Atomically updates a card's materialized valuation state (`marketValueCents`, `priceConfidence`,
 * `priceSampleCount`, `athCents`) and records a change-only `price_snapshots` row.
 */
export function recordCardValuation(
  db: WaxlyDb,
  cardId: string,
  valuation: NormalizedValuation,
  options: {
    nowMs?: number;
    recordSnapshot?: boolean;
    minConfidence?: "low" | "medium" | "high";
  } = {}
): { snapshotRecorded: boolean; preserved: boolean } {
  const nowMs = options.nowMs ?? Date.now();
  const recordSnapshot = options.recordSnapshot !== false;
  const minConfidence = options.minConfidence ?? "medium";
  let snapshotRecorded = false;
  let preserved = false;

  db.transaction((tx) => {
    const existing = tx
      .select({
        marketValueCents: cards.marketValueCents,
        priceConfidence: cards.priceConfidence,
        athCents: cards.athCents,
        prev30dCents: cards.prev30dCents,
      })
      .from(cards)
      .where(eq(cards.id, cardId))
      .get();

    if (!existing) return;

    const snap30dAgo = tx
      .select({ marketValueCents: priceSnapshots.marketValueCents })
      .from(priceSnapshots)
      .where(
        and(eq(priceSnapshots.cardId, cardId), lte(priceSnapshots.recordedAt, nowMs - 30 * DAY_MS))
      )
      .orderBy(desc(priceSnapshots.recordedAt))
      .limit(1)
      .get();

    const hasSoldValue = valuation.marketValueCents > 0;
    const isUnvalidatedSingleApiComp =
      minConfidence !== "low" &&
      valuation.source === "api" &&
      valuation.confidence === "low" &&
      valuation.sampleCount < 2;
    const isLowSampleOverBaseline =
      minConfidence !== "low" &&
      existing.marketValueCents > 0 &&
      valuation.confidence === "low" &&
      valuation.sampleCount < 2 &&
      valuation.source !== "sale";
    const isBelowHighConfidence =
      minConfidence === "high" &&
      valuation.source !== "sale" &&
      valuation.confidence !== "high";

    if (
      !hasSoldValue ||
      isUnvalidatedSingleApiComp ||
      isLowSampleOverBaseline ||
      isBelowHighConfidence
    ) {
      const shouldPreserve =
        isLowSampleOverBaseline || isUnvalidatedSingleApiComp || isBelowHighConfidence;
      if (shouldPreserve) preserved = true;
      tx.update(cards)
        .set({
          ...(valuation.listedPriceCents && valuation.listedPriceCents > 0
            ? { listedPriceCents: valuation.listedPriceCents }
            : {}),
          lastPriceSyncAt: nowMs,
          lastPriceSyncStatus: shouldPreserve ? "preserved" : "no_data",
          updatedAt: nowMs,
        })
        .where(eq(cards.id, cardId))
        .run();
      return;
    }

    const nextAth = Math.max(existing.athCents ?? 0, valuation.marketValueCents);
    const nextPrev30d =
      snap30dAgo?.marketValueCents ??
      (existing.prev30dCents > 0
        ? existing.prev30dCents
        : existing.marketValueCents > 0
          ? existing.marketValueCents
          : valuation.marketValueCents);

    tx.update(cards)
      .set({
        marketValueCents: valuation.marketValueCents,
        ...(valuation.listedPriceCents && valuation.listedPriceCents > 0
          ? { listedPriceCents: valuation.listedPriceCents }
          : {}),
        priceConfidence: valuation.confidence,
        priceSampleCount: valuation.sampleCount,
        athCents: nextAth,
        prev30dCents: nextPrev30d,
        lastPriceSyncAt: nowMs,
        lastPriceSyncStatus: "updated",
        updatedAt: nowMs,
      })
      .where(eq(cards.id, cardId))
      .run();

    if (!recordSnapshot) return;

    const latestSnap = tx
      .select({
        marketValueCents: priceSnapshots.marketValueCents,
        confidence: priceSnapshots.confidence,
        recordedAt: priceSnapshots.recordedAt,
      })
      .from(priceSnapshots)
      .where(eq(priceSnapshots.cardId, cardId))
      .orderBy(desc(priceSnapshots.recordedAt))
      .limit(1)
      .get();

    // Change-only snapshot rule: skip duplicate row if price + confidence unchanged within 30d
    const isUnchanged =
      latestSnap &&
      latestSnap.marketValueCents === valuation.marketValueCents &&
      latestSnap.confidence === valuation.confidence &&
      nowMs - latestSnap.recordedAt < 30 * DAY_MS;

    if (!isUnchanged) {
      tx.insert(priceSnapshots)
        .values({
          id: crypto.randomUUID(),
          cardId,
          marketValueCents: valuation.marketValueCents,
          sampleCount: valuation.sampleCount,
          confidence: valuation.confidence,
          granularity: "daily",
          source: valuation.source,
          recordedAt: nowMs,
        })
        .run();
      snapshotRecorded = true;
    }
  });

  return { snapshotRecorded, preserved };
}

/**
 * Tiered historical snapshot compaction for 10,000+ cards x 10+ years:
 * - 0-90 days: daily resolution
 * - 90 days - 2 years: 1 weekly point per card
 * - 2+ years: 1 monthly point per card
 */
export function compactHistoricalSnapshots(
  db: WaxlyDb,
  nowMs: number = Date.now()
): { compactedToWeekly: number; compactedToMonthly: number } {
  const weeklyCutoff = nowMs - NINETY_DAYS_MS;
  const monthlyCutoff = nowMs - TWO_YEARS_MS;

  let compactedToWeekly = 0;
  let compactedToMonthly = 0;

  db.transaction((tx) => {
    const CHUNK_SIZE = 500;

    // 1. Compact daily (>90d) -> weekly
    const oldDaily = tx
      .select({
        id: priceSnapshots.id,
        cardId: priceSnapshots.cardId,
        recordedAt: priceSnapshots.recordedAt,
      })
      .from(priceSnapshots)
      .where(and(eq(priceSnapshots.granularity, "daily"), lt(priceSnapshots.recordedAt, weeklyCutoff)))
      .orderBy(desc(priceSnapshots.recordedAt))
      .all();

    const existingWeekly = tx
      .select({
        cardId: priceSnapshots.cardId,
        recordedAt: priceSnapshots.recordedAt,
      })
      .from(priceSnapshots)
      .where(eq(priceSnapshots.granularity, "weekly"))
      .all();
    const keptWeeklyKeys = new Set<string>(
      existingWeekly.map((r) => `${r.cardId}::${getIsoWeekKey(r.recordedAt)}`)
    );
    const promoteToWeeklyIds: string[] = [];
    const deleteDailyIds: string[] = [];
    for (const row of oldDaily) {
      const key = `${row.cardId}::${getIsoWeekKey(row.recordedAt)}`;
      if (!keptWeeklyKeys.has(key)) {
        keptWeeklyKeys.add(key);
        promoteToWeeklyIds.push(row.id);
      } else {
        deleteDailyIds.push(row.id);
      }
    }
    for (let i = 0; i < promoteToWeeklyIds.length; i += CHUNK_SIZE) {
      tx.update(priceSnapshots)
        .set({ granularity: "weekly" })
        .where(inArray(priceSnapshots.id, promoteToWeeklyIds.slice(i, i + CHUNK_SIZE)))
        .run();
    }
    for (let i = 0; i < deleteDailyIds.length; i += CHUNK_SIZE) {
      tx.delete(priceSnapshots)
        .where(inArray(priceSnapshots.id, deleteDailyIds.slice(i, i + CHUNK_SIZE)))
        .run();
    }
    compactedToWeekly = deleteDailyIds.length;

    // 2. Compact weekly (>2y) -> monthly
    const oldWeekly = tx
      .select({
        id: priceSnapshots.id,
        cardId: priceSnapshots.cardId,
        recordedAt: priceSnapshots.recordedAt,
      })
      .from(priceSnapshots)
      .where(and(eq(priceSnapshots.granularity, "weekly"), lt(priceSnapshots.recordedAt, monthlyCutoff)))
      .orderBy(desc(priceSnapshots.recordedAt))
      .all();

    const existingMonthly = tx
      .select({
        cardId: priceSnapshots.cardId,
        recordedAt: priceSnapshots.recordedAt,
      })
      .from(priceSnapshots)
      .where(eq(priceSnapshots.granularity, "monthly"))
      .all();
    const keptMonthlyKeys = new Set<string>(
      existingMonthly.map((r) => `${r.cardId}::${getMonthKey(r.recordedAt)}`)
    );
    const promoteToMonthlyIds: string[] = [];
    const deleteWeeklyIds: string[] = [];
    for (const row of oldWeekly) {
      const key = `${row.cardId}::${getMonthKey(row.recordedAt)}`;
      if (!keptMonthlyKeys.has(key)) {
        keptMonthlyKeys.add(key);
        promoteToMonthlyIds.push(row.id);
      } else {
        deleteWeeklyIds.push(row.id);
      }
    }
    for (let i = 0; i < promoteToMonthlyIds.length; i += CHUNK_SIZE) {
      tx.update(priceSnapshots)
        .set({ granularity: "monthly" })
        .where(inArray(priceSnapshots.id, promoteToMonthlyIds.slice(i, i + CHUNK_SIZE)))
        .run();
    }
    for (let i = 0; i < deleteWeeklyIds.length; i += CHUNK_SIZE) {
      tx.delete(priceSnapshots)
        .where(inArray(priceSnapshots.id, deleteWeeklyIds.slice(i, i + CHUNK_SIZE)))
        .run();
    }
    compactedToMonthly = deleteWeeklyIds.length;
  });

  return { compactedToWeekly, compactedToMonthly };
}
