import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, notInArray } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards, notifications, type NewNotificationRow, type NotificationRow } from "@/db/schema";
import { buildWeeklyDigest, getIsoWeekKey } from "./digest";
import { auditVaultHygiene, calculateCardMomentum } from "./hygiene";
import { formatCents } from "./portfolio";
import { getOrBackfillPortfolioHistory } from "./portfolioHistory";
import { detectSellSignals } from "./sellSignals";
import { getNotificationPreferences } from "./settings";
import { getCardAthMapFromDb, getRecentSnapshotsDays, groupSnapshotsByCard } from "./snapshots";
import { NON_OWNED_STATUSES, type NotificationType } from "./validation";

const DAY_MS = 86_400_000;

export interface NotificationFeedResult {
  notifications: NotificationRow[];
  unreadCount: number;
  unreadCardIds: string[];
}

function buildCardSignalNotifications(params: {
  userId: string;
  weekKey: string;
  nowMs: number;
  prefs: ReturnType<typeof getNotificationPreferences>;
  ownedCards: Array<{
    id: string;
    name: string;
    setName: string;
    quantity: number;
    costBasisCents: number;
    marketValueCents: number;
    lastPriceSyncAt: number | null;
  }>;
  snapshots: ReturnType<typeof getRecentSnapshotsDays>;
  athMap: ReturnType<typeof getCardAthMapFromDb>;
}): NewNotificationRow[] {
  const { userId, weekKey, nowMs, prefs, ownedCards, snapshots, athMap } = params;
  const rows: NewNotificationRow[] = [];
  const snapsByCard = groupSnapshotsByCard(snapshots);

  const sellSignals = detectSellSignals(
    ownedCards,
    snapshots,
    { min7dSpikePercent: prefs.pricePopPercent },
    nowMs
  );
  for (const sig of sellSignals) {
    rows.push({
      id: randomUUID(),
      userId,
      cardId: sig.cardId,
      type: "price_pop",
      severity: "positive",
      title: `${sig.name} popped (${sig.reasons.join(" • ")})`,
      message: `Current value ${formatCents(sig.marketValueCents)} (${sig.reasons.join(", ")}). Consider reviewing take-profit targets.`,
      dedupeKey: `pop:${sig.cardId}:${weekKey}`,
      createdAt: nowMs,
    });
  }

  for (const card of ownedCards) {
    const cardSnaps = snapsByCard.get(card.id) ?? [];
    const momentum = calculateCardMomentum(cardSnaps, nowMs);
    if (momentum && momentum.deltaPercent <= -prefs.priceDropPercent) {
      rows.push({
        id: randomUUID(),
        userId,
        cardId: card.id,
        type: "price_drop",
        severity: "warning",
        title: `${card.name} dropped ${momentum.deltaPercent}% (7D vs 30D)`,
        message: `Market value is ${formatCents(card.marketValueCents)}. Recent 7-day average is ${Math.abs(momentum.deltaPercent)}% below its 30-day average.`,
        dedupeKey: `drop:${card.id}:${weekKey}`,
        createdAt: nowMs,
      });
    }

    const ath = athMap[card.id];
    if (ath?.atAth && cardSnaps.length >= 2 && card.marketValueCents > 0) {
      rows.push({
        id: randomUUID(),
        userId,
        cardId: card.id,
        type: "ath_reached",
        severity: "positive",
        title: `${card.name} hit a new All-Time High`,
        message: `Reached ${formatCents(card.marketValueCents)}, matching its highest tracked valuation.`,
        dedupeKey: `ath:${card.id}:${weekKey}`,
        createdAt: nowMs,
      });
    }
  }

  // Hygiene alerts: missing valuation + custom stale_days threshold
  const hygiene = auditVaultHygiene(ownedCards, nowMs);
  const staleCutoffMs = nowMs - prefs.staleDays * DAY_MS;

  for (const item of hygiene.items) {
    if (item.issues.includes("zero_market")) {
      rows.push({
        id: randomUUID(),
        userId,
        cardId: item.cardId,
        type: "missing_valuation",
        severity: "warning",
        title: `${item.name} is missing a market valuation`,
        message: `Market value is $0.00. Run a price sync or enter a manual valuation.`,
        dedupeKey: `missing_val:${item.cardId}`,
        createdAt: nowMs,
      });
    }
  }

  for (const card of ownedCards) {
    if (card.lastPriceSyncAt !== null && card.lastPriceSyncAt < staleCutoffMs) {
      rows.push({
        id: randomUUID(),
        userId,
        cardId: card.id,
        type: "stale_sync",
        severity: "info",
        title: `${card.name} price sync is stale (${prefs.staleDays}+ days)`,
        message: `Last synced more than ${prefs.staleDays} days ago. Sync pricing to keep valuations current.`,
        dedupeKey: `stale:${card.id}:${weekKey}`,
        createdAt: nowMs,
      });
    }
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

  const prefs = getNotificationPreferences(db, userId);
  const weekKey = getIsoWeekKey(nowMs);

  const ownedCards = db
    .select({
      id: cards.id,
      name: cards.name,
      setName: cards.setName,
      quantity: cards.quantity,
      costBasisCents: cards.costBasisCents,
      marketValueCents: cards.marketValueCents,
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
    const staleSyncCount = candidates.filter((c) => c.type === "stale_sync").length;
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
  db.transaction((tx) => {
    for (const row of candidates) {
      const res = tx
        .insert(notifications)
        .values(row)
        .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] })
        .run();
      inserted += res.changes;
    }
  });

  return { inserted };
}

/** Lists active (non-dismissed) notifications and unread summary counts for `userId`. */
export function listUserNotifications(
  db: WaxlyDb,
  userId: string,
  options: { unreadOnly?: boolean; cardId?: string; type?: NotificationType; limit?: number } = {}
): NotificationFeedResult {
  const activeWhere = and(eq(notifications.userId, userId), isNull(notifications.dismissedAt));
  const allActive = db
    .select()
    .from(notifications)
    .where(activeWhere)
    .orderBy(desc(notifications.createdAt))
    .all();

  const unreadItems = allActive.filter((n) => n.readAt === null);
  const unreadCardIds = Array.from(
    new Set(unreadItems.map((n) => n.cardId).filter((id): id is string => Boolean(id)))
  );

  let filtered = allActive;
  if (options.unreadOnly) {
    filtered = filtered.filter((n) => n.readAt === null);
  }
  if (options.cardId) {
    filtered = filtered.filter((n) => n.cardId === options.cardId);
  }
  if (options.type) {
    filtered = filtered.filter((n) => n.type === options.type);
  }
  if (options.limit && options.limit > 0) {
    filtered = filtered.slice(0, options.limit);
  }

  return {
    notifications: filtered,
    unreadCount: unreadItems.length,
    unreadCardIds,
  };
}

/** Marks selected or all notifications as read, unread, or dismissed inside a transaction. */
export function applyNotificationAction(
  db: WaxlyDb,
  userId: string,
  input: {
    action: "read" | "unread" | "dismiss" | "read_all";
    notificationIds?: string[];
  },
  nowMs: number = Date.now()
): { updated: number } {
  return db.transaction((tx) => {
    if (input.action === "read_all") {
      const res = tx
        .update(notifications)
        .set({ readAt: nowMs })
        .where(
          and(
            eq(notifications.userId, userId),
            isNull(notifications.dismissedAt),
            isNull(notifications.readAt)
          )
        )
        .run();
      return { updated: res.changes };
    }

    const ids = input.notificationIds ?? [];
    if (ids.length === 0) return { updated: 0 };

    const scope = and(eq(notifications.userId, userId), inArray(notifications.id, ids));
    if (input.action === "dismiss") {
      const res = tx.update(notifications).set({ dismissedAt: nowMs }).where(scope).run();
      return { updated: res.changes };
    }

    const res = tx
      .update(notifications)
      .set({ readAt: input.action === "read" ? nowMs : null })
      .where(scope)
      .run();
    return { updated: res.changes };
  });
}
