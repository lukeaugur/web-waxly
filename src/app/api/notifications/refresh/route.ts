import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { generateAndSyncUserNotifications, listUserNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export const POST = withAuth(async (_request, userId) => {
  const db = getDb();
  const { inserted } = generateAndSyncUserNotifications(db, userId);
  const feed = listUserNotifications(db, userId);
  return NextResponse.json({ inserted, ...feed });
}, "api/notifications/refresh");
