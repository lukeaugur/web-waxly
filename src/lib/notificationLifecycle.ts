import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { notifications, type NotificationRow } from "@/db/schema";
import type { NotificationType } from "./validation";

export interface NotificationFeedResult {
  notifications: NotificationRow[];
  unreadCount: number;
  readCount: number;
  savedCount: number;
  deletedCount: number;
  unreadCardIds: string[];
}

export type NotificationLifecycleFilter = "unread" | "read" | "saved" | "deleted";

/** Lists notifications across lifecycle buckets (unread, read, saved, deleted) for `userId`. */
export function listUserNotifications(
  db: WaxlyDb,
  userId: string,
  options: {
    unreadOnly?: boolean;
    status?: NotificationLifecycleFilter;
    cardId?: string;
    type?: NotificationType;
    limit?: number;
  } = {}
): NotificationFeedResult {
  const allRows = db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .all();

  const activeRows = allRows.filter((n) => n.dismissedAt === null);
  const unreadItems = activeRows.filter((n) => n.readAt === null);
  const readItems = activeRows.filter((n) => n.readAt !== null);
  const savedItems = activeRows.filter((n) => n.savedAt !== null);
  const deletedItems = allRows.filter((n) => n.dismissedAt !== null);

  const unreadCardIds = Array.from(
    new Set(unreadItems.map((n) => n.cardId).filter((id): id is string => Boolean(id)))
  );

  let filtered = allRows;
  if (options.unreadOnly || options.status === "unread") {
    filtered = unreadItems;
  } else if (options.status === "read") {
    filtered = readItems;
  } else if (options.status === "saved") {
    filtered = savedItems;
  } else if (options.status === "deleted") {
    filtered = deletedItems;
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
    readCount: readItems.length,
    savedCount: savedItems.length,
    deletedCount: deletedItems.length,
    unreadCardIds,
  };
}

/** Updates notification lifecycle state (read/unread, save/unsave, delete/restore/purge) atomically. */
export function applyNotificationAction(
  db: WaxlyDb,
  userId: string,
  input: {
    action:
      | "read"
      | "unread"
      | "save"
      | "unsave"
      | "delete"
      | "restore"
      | "purge"
      | "purge_deleted"
      | "read_all";
    notificationIds?: string[];
  },
  nowMs: number = Date.now()
): { updated: number } {
  return db.transaction((tx) => {
    if (input.action === "purge_deleted") {
      const res = tx
        .delete(notifications)
        .where(and(eq(notifications.userId, userId), isNotNull(notifications.dismissedAt)))
        .run();
      return { updated: res.changes };
    }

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

    if (input.action === "purge") {
      const res = tx.delete(notifications).where(scope).run();
      return { updated: res.changes };
    }
    if (input.action === "delete") {
      const res = tx.update(notifications).set({ dismissedAt: nowMs }).where(scope).run();
      return { updated: res.changes };
    }
    if (input.action === "restore") {
      const res = tx.update(notifications).set({ dismissedAt: null }).where(scope).run();
      return { updated: res.changes };
    }
    if (input.action === "save") {
      const res = tx
        .update(notifications)
        .set({ savedAt: nowMs, readAt: nowMs, dismissedAt: null })
        .where(scope)
        .run();
      return { updated: res.changes };
    }
    if (input.action === "unsave") {
      const res = tx.update(notifications).set({ savedAt: null }).where(scope).run();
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
