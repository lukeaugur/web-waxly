import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  dispatchExternalNotifications,
  isValidNotificationWebhookUrl,
} from "../externalNotifications";
import { upsertSettings } from "../settings";

function createTestDb() {
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: "drizzle" });
  return { db, sqlite };
}

describe("externalNotifications", () => {
  it("validates notification webhook URLs and blocks cloud metadata endpoints", () => {
    expect(isValidNotificationWebhookUrl("https://discord.com/api/webhooks/123/abc")).toBe(true);
    expect(isValidNotificationWebhookUrl("https://ntfy.sh/waxly-alerts")).toBe(true);
    expect(isValidNotificationWebhookUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isValidNotificationWebhookUrl("ftp://example.com")).toBe(false);
  });

  it("dispatches alerts to configured Discord, ntfy, and Pushover channels", async () => {
    const { db, sqlite } = createTestDb();
    try {
      upsertSettings(
        db,
        {
          notify_discord_webhook_url: "https://discord.com/api/webhooks/1/a",
          notify_ntfy_topic_url: "https://ntfy.sh/waxly-test",
          notify_pushover_user_key: "u-key",
          notify_pushover_api_token: "a-token",
        },
        "user-1"
      );

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("ok", { status: 200 }));

      const res = await dispatchExternalNotifications(
        db,
        "user-1",
        [{ title: "Black Lotus popped", message: "Up 25%" }],
        fetchMock
      );

      expect(res.sentChannels).toEqual(["discord", "ntfy", "pushover"]);
      expect(res.errors).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      sqlite.close();
    }
  });
});
