import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { dispatchExternalNotifications } from "@/lib/externalNotifications";

export const POST = withAuth(async (_request, userId) => {
  const db = getDb();
  const result = await dispatchExternalNotifications(db, userId, [
    {
      title: "Test Alert",
      message: "Your Waxly external notification channel is connected.",
      severity: "info",
    },
  ]);

  if (result.sentChannels.length === 0 && result.errors.length === 0) {
    return NextResponse.json(
      { error: "Configure at least one Discord, ntfy, or Pushover channel first." },
      { status: 400 }
    );
  }

  return NextResponse.json(result);
}, "api/notifications/test");
