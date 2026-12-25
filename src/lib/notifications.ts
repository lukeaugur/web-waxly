import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, lte, notInArray } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, notifications, type NewNotificationRow } from "@/db/schema";
import { buildWeeklyDigest, getIsoWeekKey } from "./digest";
import { calculateCardMomentum } from "./hygiene";
import { formatCents } from "./portfolio";
import { getOrBackfillPortfolioHistory } from "./portfolioHistory";
import { detectSellSignals } from "./sellSignals";
import { getNotificationPreferences } from "./settings";
import { getCardAthMapFromDb, getRecentSnapshotsDays, groupSnapshotsByCard } from "./snapshots";
import { NON_OWNED_STATUSES, type NotificationType } from "./validation";
import { dispatchExternalNotifications } from "./externalNotifications";
export {
  applyNotificationAction,
  listUserNotifications,
  type NotificationFeedResult,
  type NotificationLifecycleFilter,
} from "./notificationLifecycle";

const DAY_MS = 86_400_000;
export const DELETED_RETENTION_DAYS = 30;
export const DELETED_RETENTION_MS = DELETED_RETENTION_DAYS * DAY_MS;
export const AUTO_READ_DAYS = 14;
export const AUTO_READ_MS = AUTO_READ_DAYS * DAY_MS;
const MAX_ALERTS_PER_TYPE = 5;
const MIN_STANDALONE_ATH_MARGIN_PCT = 5;
const MAX_PLAUSIBLE_SPIKE_PCT = 1000;

const PRICE_MOVEMENT_TYPES: NotificationType[] = ["price_pop", "price_drop", "ath_reached"];

function normalizeCardIdentityKey(card: {
  name: string;
  setName: string;
  cardNumber?: string | null;
}): string {
  return [
    card.name.trim().toLowerCase(),
    card.setName.trim().toLowerCase(),
    (card.cardNumber ?? "").trim().toLowerCase(),
  ].join("|");
}

function getPriorPeakCents(
  cardSnaps: Array<{ marketValueCents: number; recordedAt: number }>
): number {
  if (cardSnaps.length < 2) return 0;
  const sorted = [...cardSnaps].sort((a, b) => a.recordedAt - b.recordedAt);
  let peak = 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i].marketValueCents > peak) peak = sorted[i].marketValueCents;
  }
  return peak;
}

/** Auto-marks unread price-movement notifications older than 14 days as read. */
export function autoReadExpiredPriceAlerts(
  db: WaxlyDb,
  userId: string,
  nowMs: number = Date.now()
): { updated: number } {
  const cutoffMs = nowMs - AUTO_READ_MS;
  const res = db
    .update(notifications)
    .set({ readAt: nowMs })
    .where(
      and(
        eq(notifications.userId, userId),
        inArray(notifications.type, PRICE_MOVEMENT_TYPES),
        isNull(notifications.dismissedAt),
        isNull(notifications.readAt),
        lte(notifications.createdAt, cutoffMs)
      )
    )
    .run();
  return { updated: res.changes };
}

/** Permanently deletes notifications that have been in the Deleted state for 30+ days. */
export function purgeExpiredDeletedNotifications(
  db: WaxlyDb,
  userId: string,
  nowMs: number = Date.now()
): { purged: number } {
  const cutoffMs = nowMs - DELETED_RETENTION_MS;
  const res = db
    .delete(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        isNotNull(notifications.dismissedAt),
        lte(notifications.dismissedAt, cutoffMs)
      )
    )
    .run();
  return { purged: res.changes };
}

type SignalCard = {
  id: string;
  name: string;
  setName: string;
  cardNumber?: string | null;
  quantity: number;
  costBasisCents: number;
  marketValueCents: number;
  priceConfidence?: string | null;
  priceSampleCount?: number;
  lastPriceSyncAt: number | null;
};

function buildHygieneAlerts(params: {
  userId: string;
  weekKey: string;
  nowMs: number;
  staleDays: number;
  ownedCards: SignalCard[];
}): NewNotificationRow[] {
  const { userId, weekKey, nowMs, staleDays, ownedCards } = params;
  const rows: NewNotificationRow[] = [];

  const zeroMarketItems = ownedCards.filter((c) => c.marketValueCents <= 0);
  if (zeroMarketItems.length === 1) {
    const only = zeroMarketItems[0];
    rows.push({
      id: randomUUID(),
      userId,
      cardId: only.id,
      type: "missing_valuation",
      severity: "warning",
      title: `${only.name} is missing a sold valuation`,
      message: `Market value is $0.00. Run a price sync or enter a manual valuation.`,
      dedupeKey: `missing_val:${weekKey}`,
      createdAt: nowMs,
    });
  } else if (zeroMarketItems.length > 1) {
    const preview = zeroMarketItems
      .slice(0, 3)
      .map((i) => i.name)
      .join(", ");
    const suffix = zeroMarketItems.length > 3 ? `, +${zeroMarketItems.length - 3} more` : "";
    rows.push({
      id: randomUUID(),
      userId,
      cardId: null,
      type: "missing_valuation",
      severity: "warning",
      title: `${zeroMarketItems.length} cards are missing a sold valuation`,
      message: `Cards at $0.00 sold value: ${preview}${suffix}. Run a price sync or enter manual valuations.`,
      dedupeKey: `missing_val:${weekKey}`,
      createdAt: nowMs,
    });
  }

  const staleCutoffMs = nowMs - staleDays * DAY_MS;
  const staleCards = ownedCards.filter(
    (c) => c.lastPriceSyncAt !== null && c.lastPriceSyncAt < staleCutoffMs
  );
  if (staleCards.length === 1) {
    const only = staleCards[0];
    rows.push({
      id: randomUUID(),
      userId,
      cardId: only.id,
      type: "stale_sync",
      severity: "info",
      title: `${only.name} price sync is stale (${staleDays}+ days)`,
      message: `Last synced more than ${staleDays} days ago. Sync pricing to keep valuations current.`,
      dedupeKey: `stale:${weekKey}`,
      createdAt: nowMs,
    });
  } else if (staleCards.length > 1) {
    const preview = staleCards
      .slice(0, 3)
      .map((c) => c.name)
      .join(", ");
    const suffix = staleCards.length > 3 ? `, +${staleCards.length - 3} more` : "";
    rows.push({
      id: randomUUID(),
      userId,
      cardId: null,
      type: "stale_sync",
      severity: "info",
      title: `${staleCards.length} cards have stale pricing (${staleDays}+ days)`,
      message: `Not synced in ${staleDays}+ days: ${preview}${suffix}. Run a price sync from the Sync Log.`,
      dedupeKey: `stale:${weekKey}`,
      createdAt: nowMs,
    });
  }

  return rows;
}

function buildPricePopAlerts(params: {
  userId: string;
  weekKey: string;
  nowMs: number;
  pricePopPercent: number;
  eligibleCards: SignalCard[];
  cardById: Map<string, SignalCard>;
  formatDisplayName: (card: Pick<SignalCard, "name" | "setName" | "cardNumber">) => string;
  snapshots: ReturnType<typeof getRecentSnapshotsDays>;
  athMap: ReturnType<typeof getCardAthMapFromDb>;
  claimedIdentities: Set<string>;
}): NewNotificationRow[] {
  const {
    userId,
    weekKey,
    nowMs,
    pricePopPercent,
    eligibleCards,
    cardById,
    formatDisplayName,
    snapshots,
    athMap,
    claimedIdentities,
  } = params;

  const rawPopSignals = detectSellSignals(
    eligibleCards,
    snapshots,
    {
      min7dSpikePercent: pricePopPercent,
      includeCostMultiple: false,
      limit: eligibleCards.length,
    },
    nowMs
  );

  const bestPopByIdentity = new Map<string, (typeof rawPopSignals)[number]>();
  for (const sig of rawPopSignals) {
    if ((sig.spikePercent ?? 0) > MAX_PLAUSIBLE_SPIKE_PCT) continue;
    const card = cardById.get(sig.cardId);
    if (!card) continue;
    const identityKey = normalizeCardIdentityKey(card);
    const prev = bestPopByIdentity.get(identityKey);
    if (!prev || (sig.spikePercent ?? 0) > (prev.spikePercent ?? 0)) {
      bestPopByIdentity.set(identityKey, sig);
    }
  }

  const topPops = Array.from(bestPopByIdentity.entries())
    .sort((a, b) => {
      const pctDiff = (b[1].spikePercent ?? 0) - (a[1].spikePercent ?? 0);
      return pctDiff !== 0 ? pctDiff : b[1].marketValueCents - a[1].marketValueCents;
    })
    .slice(0, MAX_ALERTS_PER_TYPE);

  return topPops.map(([identityKey, sig]) => {
    claimedIdentities.add(identityKey);
    const card = cardById.get(sig.cardId);
    const displayName = card ? formatDisplayName(card) : sig.name;
    const isAlsoAth = Boolean(card && athMap[card.id]?.atAth);
    const tags = isAlsoAth ? [...sig.reasons, "New ATH"] : sig.reasons;
    return {
      id: randomUUID(),
      userId,
      cardId: sig.cardId,
      type: "price_pop",
      severity: "positive",
      title: `${displayName} popped (${tags.join(" • ")})`,
      message: `Market value ${formatCents(sig.marketValueCents)} (${tags.join(", ")}). Consider reviewing take-profit targets.`,
      dedupeKey: `pop:${identityKey}:${weekKey}`,
      createdAt: nowMs,
    };
  });
}

function buildAthAndDropAlerts(params: {
  userId: string;
  weekKey: string;
  nowMs: number;
  prefs: ReturnType<typeof getNotificationPreferences>;
  ownedCards: SignalCard[];
  formatDisplayName: (card: Pick<SignalCard, "name" | "setName" | "cardNumber">) => string;
  snapsByCard: Map<string, ReturnType<typeof getRecentSnapshotsDays>>;
  athMap: ReturnType<typeof getCardAthMapFromDb>;
  claimedIdentities: Set<string>;
}): NewNotificationRow[] {
  const { userId, weekKey, nowMs, prefs, ownedCards, formatDisplayName, snapsByCard, athMap, claimedIdentities } =
    params;
  const rows: NewNotificationRow[] = [];
  const minValueCents = prefs.minCardValueCents;
  const bestAthByIdentity = new Map<string, { card: SignalCard; marginPct: number }>();
  const bestDropByIdentity = new Map<string, { card: SignalCard; deltaPercent: number }>();

  for (const card of ownedCards) {
    if (card.priceConfidence === "low" && (card.priceSampleCount ?? 0) < 2) continue;
    const identityKey = normalizeCardIdentityKey(card);
    if (claimedIdentities.has(identityKey)) continue;

    const cardSnaps = snapsByCard.get(card.id) ?? [];
    const ath = athMap[card.id];
    if (
      prefs.athAlertsEnabled &&
      ath?.atAth &&
      cardSnaps.length >= 2 &&
      card.marketValueCents >= minValueCents
    ) {
      const priorPeak = getPriorPeakCents(cardSnaps);
      const marginPct =
        priorPeak > 0 ? ((card.marketValueCents - priorPeak) / priorPeak) * 100 : 0;
      if (marginPct >= MIN_STANDALONE_ATH_MARGIN_PCT) {
        const prev = bestAthByIdentity.get(identityKey);
        if (!prev || marginPct > prev.marginPct) {
          bestAthByIdentity.set(identityKey, { card, marginPct });
        }
      }
    }

    const momentum = calculateCardMomentum(cardSnaps, nowMs);
    const maxRecentValue = Math.max(
      card.marketValueCents,
      ...cardSnaps.map((s) => s.marketValueCents)
    );
    if (
      momentum &&
      momentum.deltaPercent <= -prefs.priceDropPercent &&
      maxRecentValue >= minValueCents
    ) {
      const prev = bestDropByIdentity.get(identityKey);
      if (!prev || momentum.deltaPercent < prev.deltaPercent) {
        bestDropByIdentity.set(identityKey, { card, deltaPercent: momentum.deltaPercent });
      }
    }
  }

  // Emit ATH before price_drop so one card identity gets only one winning signal per week
  const topAths = Array.from(bestAthByIdentity.entries())
    .sort((a, b) => b[1].marginPct - a[1].marginPct)
    .slice(0, MAX_ALERTS_PER_TYPE);

  for (const [identityKey, { card, marginPct }] of topAths) {
    claimedIdentities.add(identityKey);
    const roundedMargin = Math.round(marginPct);
    rows.push({
      id: randomUUID(),
      userId,
      cardId: card.id,
      type: "ath_reached",
      severity: "positive",
      title: `${formatDisplayName(card)} hit a new All-Time High (+${roundedMargin}%)`,
      message: `Reached ${formatCents(card.marketValueCents)}, beating its prior tracked peak by ${roundedMargin}%.`,
      dedupeKey: `ath:${identityKey}:${weekKey}`,
      createdAt: nowMs,
    });
  }

  const topDrops = Array.from(bestDropByIdentity.entries())
    .filter(([identityKey]) => !claimedIdentities.has(identityKey))
    .sort((a, b) => a[1].deltaPercent - b[1].deltaPercent)
    .slice(0, MAX_ALERTS_PER_TYPE);

  for (const [identityKey, { card, deltaPercent }] of topDrops) {
    claimedIdentities.add(identityKey);
    rows.push({
      id: randomUUID(),
      userId,
      cardId: card.id,
      type: "price_drop",
      severity: "warning",
      title: `${formatDisplayName(card)} dropped ${deltaPercent}% (7D vs 30D)`,
      message: `Market value is ${formatCents(card.marketValueCents)}. Recent 7-day average is ${Math.abs(deltaPercent)}% below its 30-day average.`,
      dedupeKey: `drop:${identityKey}:${weekKey}`,
      createdAt: nowMs,
    });
  }

  return rows;
}

function buildCardSignalNotifications(params: {
  userId: string;
  weekKey: string;
  nowMs: number;
  prefs: ReturnType<typeof getNotificationPreferences>;
  ownedCards: SignalCard[];
  snapshots: ReturnType<typeof getRecentSnapshotsDays>;
  athMap: ReturnType<typeof getCardAthMapFromDb>;
}): NewNotificationRow[] {
  const { userId, weekKey, nowMs, prefs, ownedCards, snapshots, athMap } = params;
  const snapsByCard = groupSnapshotsByCard(snapshots);
  const cardById = new Map(ownedCards.map((c) => [c.id, c]));

  const minValueCents = prefs.minCardValueCents;
  const eligibleCards = ownedCards.filter(
    (card) =>
      !(card.priceConfidence === "low" && (card.priceSampleCount ?? 0) < 2) &&
      card.marketValueCents >= minValueCents
  );

  // Count how many copies of each logical card exist so duplicate rows collapse into one alert
  const identityCounts = new Map<string, number>();
  for (const card of ownedCards) {
    const key = normalizeCardIdentityKey(card);
    identityCounts.set(key, (identityCounts.get(key) ?? 0) + 1);
  }
  const formatDisplayName = (card: Pick<SignalCard, "name" | "setName" | "cardNumber">) => {
    const copies = identityCounts.get(normalizeCardIdentityKey(card)) ?? 1;
    return copies > 1 ? `${card.name} (×${copies})` : card.name;
  };

  const claimedIdentities = new Set<string>();
  const rows: NewNotificationRow[] = [
    ...buildPricePopAlerts({
      userId,
      weekKey,
      nowMs,
      pricePopPercent: prefs.pricePopPercent,
      eligibleCards,
      cardById,
      formatDisplayName,
      snapshots,
      athMap,
      claimedIdentities,
    }),
    ...buildAthAndDropAlerts({
      userId,
      weekKey,
      nowMs,
      prefs,
      ownedCards,
      formatDisplayName,
      snapsByCard,
      athMap,
      claimedIdentities,
    }),
  ];

  if (prefs.hygieneAlertsEnabled) {
    rows.push(
      ...buildHygieneAlerts({
        userId,
        weekKey,
        nowMs,
        staleDays: prefs.staleDays,
        ownedCards,
      })
    );
  }

  return rows;
}

/**
 * Evaluates portfolio, price-movement, ATH, and hygiene signals for `userId` and
 * persists any new notifications idempotently via `(userId, dedupeKey)`.
 */
export function generateAndSyncUserNotifications(
  db: WaxlyDb,
  userId: string,
  nowMs: number = Date.now()
): { inserted: number } {
  if (!userId) return { inserted: 0 };

  purgeExpiredDeletedNotifications(db, userId, nowMs);
  autoReadExpiredPriceAlerts(db, userId, nowMs);
  const prefs = getNotificationPreferences(db, userId);
  const weekKey = getIsoWeekKey(nowMs);

  const ownedCards = db
    .select({
      id: cards.id,
      name: cards.name,
      setName: cards.setName,
      cardNumber: cards.cardNumber,
      quantity: cards.quantity,
      costBasisCents: cards.costBasisCents,
      marketValueCents: cards.marketValueCents,
      priceConfidence: cards.priceConfidence,
      priceSampleCount: cards.priceSampleCount,
      athCents: cards.athCents,
      prev30dCents: cards.prev30dCents,
      lastPriceSyncAt: cards.lastPriceSyncAt,
    })
    .from(cards)
    .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
    .all();

  if (ownedCards.length === 0) {
    return { inserted: 0 };
  }

  const cardIds = ownedCards.map((c) => c.id);
  const snapshots = getRecentSnapshotsDays(db, 30, nowMs, cardIds);
  const athMap = getCardAthMapFromDb(db, ownedCards);

  const candidates = buildCardSignalNotifications({
    userId,
    weekKey,
    nowMs,
    prefs,
    ownedCards,
    snapshots,
    athMap,
  });

  if (prefs.weeklyDigestEnabled) {
    const history = getOrBackfillPortfolioHistory(db, nowMs, userId);
    const sellSignalsCount = candidates.filter((c) => c.type === "price_pop").length;
    const staleCutoffMs = nowMs - prefs.staleDays * DAY_MS;
    const staleSyncCount = ownedCards.filter(
      (c) => c.lastPriceSyncAt !== null && c.lastPriceSyncAt < staleCutoffMs
    ).length;
    const digest = buildWeeklyDigest({
      history,
      cards: ownedCards,
      snapshots,
      sellSignalsCount,
      staleSyncCount,
      nowMs,
    });
    const sign = digest.sevenDayDeltaCents >= 0 ? "+" : "";
    const moverText = digest.topGainer
      ? ` Top mover: ${digest.topGainer.name} (+${formatCents(digest.topGainer.deltaCents)}).`
      : "";
    candidates.push({
      id: randomUUID(),
      userId,
      cardId: null,
      type: "weekly_digest",
      severity: digest.sevenDayDeltaCents >= 0 ? "positive" : "info",
      title: `Weekly Vault Report (${digest.weekKey})`,
      message: `7D change ${sign}${formatCents(digest.sevenDayDeltaCents)} • ${sellSignalsCount} price pop(s) • ${staleSyncCount} stale card(s).${moverText}`,
      dedupeKey: `weekly:${digest.weekKey}`,
      createdAt: nowMs,
    });
  }

  if (candidates.length === 0) return { inserted: 0 };

  let inserted = 0;
  const newlyInserted: NewNotificationRow[] = [];
  db.transaction((tx) => {
    for (const row of candidates) {
      const res = tx
        .insert(notifications)
        .values(row)
        .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] })
        .run();
      if (res.changes > 0) {
        inserted += res.changes;
        newlyInserted.push(row);
      }
    }
  });

  if (newlyInserted.length > 0) {
    void dispatchExternalNotifications(
      db,
      userId,
      newlyInserted.map((n) => ({
        title: n.title,
        message: n.message,
        severity: n.severity,
      }))
    );
  }

  return { inserted };
}
