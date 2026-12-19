import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards, notifications, priceSnapshots } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import {
  applyNotificationAction,
  DELETED_RETENTION_MS,
  generateAndSyncUserNotifications,
  listUserNotifications,
  purgeExpiredDeletedNotifications,
} from "../notifications";
import { upsertSettings } from "../settings";

const handles: Array<{ close: () => void }> = [];

afterEach(() => {
  while (handles.length > 0) {
    handles.pop()?.close();
  }
});

describe("notifications engine", () => {
  it("generates pop, drop, ATH, stale, missing valuation, and weekly digest notifications idempotently", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    ensureTestUser(db);

    const now = Date.parse("2026-12-03T12:00:00Z");
    const day = 86_400_000;

    upsertSettings(
      db,
      {
        notify_price_pop_percent: "20",
        notify_price_drop_percent: "15",
        notify_stale_days: "14",
      },
      TEST_USER_ID
    );

    db.insert(cards)
      .values([
        {
          id: "c-pop",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Spiking Dragon",
          setName: "Alpha",
          costBasisCents: 1000,
          marketValueCents: 3000,
          lastPriceSyncAt: now - 2 * day,
          createdAt: now - 30 * day,
          updatedAt: now,
        },
        {
          id: "c-drop",
          userId: TEST_USER_ID,
          category: "pokemon",
          name: "Cooling Pikachu",
          setName: "Base",
          costBasisCents: 2000,
          marketValueCents: 1200,
          lastPriceSyncAt: now - 20 * day,
          createdAt: now - 30 * day,
          updatedAt: now,
        },
        {
          id: "c-ath",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Steady Black Lotus",
          setName: "Beta",
          costBasisCents: 1000,
          marketValueCents: 2200,
          lastPriceSyncAt: now - 2 * day,
          createdAt: now - 30 * day,
          updatedAt: now,
        },
        {
          id: "c-zero",
          userId: TEST_USER_ID,
          category: "baseball",
          name: "Unpriced Rookie",
          setName: "Topps",
          costBasisCents: 500,
          marketValueCents: 0,
          lastPriceSyncAt: null,
          createdAt: now - 5 * day,
          updatedAt: now,
        },
      ])
      .run();

    db.insert(priceSnapshots)
      .values([
        { id: "s1", cardId: "c-pop", marketValueCents: 1500, source: "api", recordedAt: now - 10 * day },
        { id: "s2", cardId: "c-pop", marketValueCents: 3000, source: "api", recordedAt: now - day },
        { id: "s3", cardId: "c-drop", marketValueCents: 2500, source: "api", recordedAt: now - 20 * day },
        { id: "s4", cardId: "c-drop", marketValueCents: 2500, source: "api", recordedAt: now - 15 * day },
        { id: "s5", cardId: "c-drop", marketValueCents: 1200, source: "api", recordedAt: now - 2 * day },
        { id: "s6", cardId: "c-ath", marketValueCents: 2000, source: "api", recordedAt: now - 10 * day },
        { id: "s7", cardId: "c-ath", marketValueCents: 2200, source: "api", recordedAt: now - day },
      ])
      .run();

    const firstRun = generateAndSyncUserNotifications(db, TEST_USER_ID, now);
    expect(firstRun.inserted).toBeGreaterThanOrEqual(5);

    // Second run in the same ISO week must be idempotent (0 new rows)
    const secondRun = generateAndSyncUserNotifications(db, TEST_USER_ID, now + 60_000);
    expect(secondRun.inserted).toBe(0);

    const feed = listUserNotifications(db, TEST_USER_ID);
    const types = new Set(feed.notifications.map((n) => n.type));
    expect(types.has("price_pop")).toBe(true);
    expect(types.has("ath_reached")).toBe(true);
    expect(types.has("price_drop")).toBe(true);
    expect(types.has("stale_sync")).toBe(true);
    expect(types.has("missing_valuation")).toBe(true);
    expect(types.has("weekly_digest")).toBe(true);
    expect(feed.unreadCardIds).toContain("c-pop");
    expect(feed.unreadCardIds).toContain("c-drop");

    const popNotification = feed.notifications.find((n) => n.type === "price_pop");
    expect(popNotification).toBeDefined();
    expect(popNotification?.title).toContain("New ATH");

    applyNotificationAction(
      db,
      TEST_USER_ID,
      { action: "read", notificationIds: [popNotification!.id] },
      now + 1000
    );
    const afterRead = listUserNotifications(db, TEST_USER_ID);
    expect(afterRead.unreadCount).toBe(feed.unreadCount - 1);

    applyNotificationAction(
      db,
      TEST_USER_ID,
      { action: "save", notificationIds: [popNotification!.id] },
      now + 1500
    );
    const afterSave = listUserNotifications(db, TEST_USER_ID, { status: "saved" });
    expect(afterSave.notifications.some((n) => n.id === popNotification!.id)).toBe(true);

    applyNotificationAction(
      db,
      TEST_USER_ID,
      { action: "delete", notificationIds: [popNotification!.id] },
      now + 2000
    );
    const afterDelete = listUserNotifications(db, TEST_USER_ID, { status: "deleted" });
    expect(afterDelete.notifications.some((n) => n.id === popNotification!.id)).toBe(true);

    applyNotificationAction(
      db,
      TEST_USER_ID,
      { action: "restore", notificationIds: [popNotification!.id] },
      now + 2500
    );
    expect(listUserNotifications(db, TEST_USER_ID, { status: "deleted" }).deletedCount).toBe(0);

    applyNotificationAction(db, TEST_USER_ID, { action: "read_all" }, now + 3000);
    expect(listUserNotifications(db, TEST_USER_ID).unreadCount).toBe(0);
  });

  it("purges all deleted notifications via purge_deleted and auto-purges deleted items older than 30 days", () => {
    const handle = createDb(":memory:");
    handles.push(handle.sqlite);
    const { db } = handle;
    ensureTestUser(db);

    const now = Date.UTC(2026, 11, 8, 12, 0, 0);
    db.insert(notifications)
      .values([
        {
          id: "n-expired",
          userId: TEST_USER_ID,
          cardId: null,
          type: "weekly_digest",
          severity: "info",
          title: "Old deleted alert",
          message: "Should auto-purge after 30 days",
          dedupeKey: "old-del",
          dismissedAt: now - DELETED_RETENTION_MS - 1000,
          createdAt: now - DELETED_RETENTION_MS - 10_000,
        },
        {
          id: "n-recent-del",
          userId: TEST_USER_ID,
          cardId: null,
          type: "weekly_digest",
          severity: "info",
          title: "Recent deleted alert",
          message: "Should remain until 30 days or manual purge",
          dedupeKey: "recent-del",
          dismissedAt: now - 5 * 86_400_000,
          createdAt: now - 6 * 86_400_000,
        },
        {
          id: "n-active",
          userId: TEST_USER_ID,
          cardId: null,
          type: "weekly_digest",
          severity: "info",
          title: "Active alert",
          message: "Should stay untouched",
          dedupeKey: "active-alert",
          dismissedAt: null,
          createdAt: now - 1000,
        },
      ])
      .run();

    const autoPurge = purgeExpiredDeletedNotifications(db, TEST_USER_ID, now);
    expect(autoPurge.purged).toBe(1);
    const afterAuto = listUserNotifications(db, TEST_USER_ID);
    expect(afterAuto.deletedCount).toBe(1);
    expect(afterAuto.notifications.some((n) => n.id === "n-expired")).toBe(false);
    expect(afterAuto.notifications.some((n) => n.id === "n-recent-del")).toBe(true);

    const manualPurge = applyNotificationAction(db, TEST_USER_ID, { action: "purge_deleted" }, now);
    expect(manualPurge.updated).toBe(1);
    const afterManual = listUserNotifications(db, TEST_USER_ID);
    expect(afterManual.deletedCount).toBe(0);
    expect(afterManual.notifications.map((n) => n.id)).toEqual(["n-active"]);
  });

  it("consolidates hygiene alerts and suppresses low-confidence or sub-$5 noise", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    ensureTestUser(db);

    const now = Date.parse("2026-12-03T12:00:00Z");
    const day = 86_400_000;

    upsertSettings(db, { notify_weekly_digest_enabled: "false" }, TEST_USER_ID);

    db.insert(cards)
      .values([
        {
          id: "c-bulk",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Penny Common",
          setName: "Alpha",
          costBasisCents: 10,
          marketValueCents: 150, // $1.50 -> below $5 floor
          priceConfidence: "high",
          priceSampleCount: 6,
          lastPriceSyncAt: now - 40 * day,
          createdAt: now - 45 * day,
          updatedAt: now,
        },
        {
          id: "c-lowconf",
          userId: TEST_USER_ID,
          category: "baseball",
          name: "1-Comp Spike",
          setName: "Topps",
          costBasisCents: 1000,
          marketValueCents: 4500,
          priceConfidence: "low",
          priceSampleCount: 1, // 1-comp probe -> should not fire pop/ATH
          lastPriceSyncAt: now - 40 * day,
          createdAt: now - 45 * day,
          updatedAt: now,
        },
        {
          id: "c-zero-1",
          userId: TEST_USER_ID,
          category: "pokemon",
          name: "Unpriced One",
          setName: "Base",
          costBasisCents: 0,
          marketValueCents: 0,
          lastPriceSyncAt: now - day,
          createdAt: now - 5 * day,
          updatedAt: now,
        },
        {
          id: "c-zero-2",
          userId: TEST_USER_ID,
          category: "pokemon",
          name: "Unpriced Two",
          setName: "Base",
          costBasisCents: 0,
          marketValueCents: 0,
          lastPriceSyncAt: now - day,
          createdAt: now - 5 * day,
          updatedAt: now,
        },
      ])
      .run();

    db.insert(priceSnapshots)
      .values([
        { id: "sb1", cardId: "c-bulk", marketValueCents: 50, source: "api", recordedAt: now - 10 * day },
        { id: "sb2", cardId: "c-bulk", marketValueCents: 150, source: "api", recordedAt: now - day },
        { id: "sl1", cardId: "c-lowconf", marketValueCents: 1500, source: "api", recordedAt: now - 10 * day },
        { id: "sl2", cardId: "c-lowconf", marketValueCents: 4500, source: "api", recordedAt: now - day },
      ])
      .run();

    generateAndSyncUserNotifications(db, TEST_USER_ID, now);
    const feed = listUserNotifications(db, TEST_USER_ID);
    const types = feed.notifications.map((n) => n.type);

    // No price_pop or ath_reached from sub-$5 or 1-comp low-confidence cards
    expect(types).not.toContain("price_pop");
    expect(types).not.toContain("ath_reached");
    // Multiple missing valuations and stale cards each consolidate into 1 summary notification
    expect(types.filter((t) => t === "missing_valuation")).toHaveLength(1);
    expect(types.filter((t) => t === "stale_sync")).toHaveLength(1);

    // Muting hygiene & ATH alerts suppresses them on subsequent runs
    upsertSettings(
      db,
      { notify_hygiene_alerts_enabled: "false", notify_ath_alerts_enabled: "false" },
      TEST_USER_ID
    );
    const nextWeek = now + 8 * day;
    generateAndSyncUserNotifications(db, TEST_USER_ID, nextWeek);
    const nextFeed = listUserNotifications(db, TEST_USER_ID);
    const recentWeekAlerts = nextFeed.notifications.filter((n) => n.createdAt === nextWeek);
    expect(recentWeekAlerts.some((n) => n.type === "missing_valuation")).toBe(false);
    expect(recentWeekAlerts.some((n) => n.type === "stale_sync")).toBe(false);
    expect(recentWeekAlerts.some((n) => n.type === "ath_reached")).toBe(false);
  });
});
