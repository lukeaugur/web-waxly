import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import {
  applyNotificationAction,
  generateAndSyncUserNotifications,
  listUserNotifications,
  purgeExpiredDeletedNotifications,
  type NotificationLifecycleFilter,
} from "@/lib/notifications";
import { NOTIFICATION_TYPES, patchNotificationsSchema, type NotificationType } from "@/lib/validation";

export const dynamic = "force-dynamic";

const LIFECYCLE_FILTERS = new Set<string>(["unread", "read", "saved", "deleted"]);

export const GET = withAuth(async (request, userId) => {
  const { searchParams } = new URL(request.url);
  const unreadOnly = searchParams.get("unreadOnly") === "true";
  const rawStatus = searchParams.get("status")?.trim();
  const status =
    rawStatus && LIFECYCLE_FILTERS.has(rawStatus)
      ? (rawStatus as NotificationLifecycleFilter)
      : undefined;
  const cardId = searchParams.get("cardId")?.trim() || undefined;
  const rawType = searchParams.get("type")?.trim();
  const type =
    rawType && (NOTIFICATION_TYPES as readonly string[]).includes(rawType)
      ? (rawType as NotificationType)
      : undefined;
  const limitParam = Number(searchParams.get("limit") || 0);
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : undefined;

  const db = getDb();
  if (searchParams.get("sync") === "true") {
    generateAndSyncUserNotifications(db, userId);
  } else {
    purgeExpiredDeletedNotifications(db, userId);
  }

  const feed = listUserNotifications(db, userId, { unreadOnly, status, cardId, type, limit });
  return NextResponse.json(feed);
}, "api/notifications");

export const PATCH = withAuth(async (request, userId) => {
  const body = await request.json().catch(() => null);
  const parsed = patchNotificationsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }

  const db = getDb();
  const { updated } = applyNotificationAction(db, userId, parsed.data);
  const feed = listUserNotifications(db, userId);
  return NextResponse.json({ updated, ...feed });
}, "api/notifications");
