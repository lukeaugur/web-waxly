import { and, eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { appSettings } from "@/db/schema";
import type { SettingKey } from "./validation";

export interface SecretSettingStatus {
  configured: boolean;
  masked: string;
  source: "db" | "env" | "none";
}

export interface PublicSettingsSnapshot {
  thecardapi_api_key: SecretSettingStatus;
  tradingcardapi_api_key: SecretSettingStatus;
  justtcg_api_key: SecretSettingStatus;
  compsniper_api_key: SecretSettingStatus;
  gemrate_api_key: SecretSettingStatus;
  serper_api_key: SecretSettingStatus;
  gemini_api_key: SecretSettingStatus;
  openai_api_key: SecretSettingStatus;
  vision_ai_provider: string;
  vision_ai_api_key: SecretSettingStatus;
  vision_ai_model: string;
  vision_ai_base_url: string;
  thecardapi_platform: "all" | "ebay" | "tcgplayer";
  auto_price_snapshot: "true" | "false";
  daily_price_sync_enabled: "true" | "false";
  notify_weekly_digest_enabled: "true" | "false";
  notify_hygiene_alerts_enabled?: "true" | "false";
  notify_ath_alerts_enabled?: "true" | "false";
  notify_min_card_value_dollars?: string;
  notify_price_pop_percent: string;
  notify_price_drop_percent: string;
  notify_stale_days: string;
  notify_discord_webhook_url: string;
  notify_ntfy_topic_url: string;
  notify_pushover_user_key: SecretSettingStatus;
  notify_pushover_api_token: SecretSettingStatus;
  last_price_sync_at: string;
  last_price_sync_summary: string;
  enabled_categories: string;
  custom_categories: string;
}

interface SettingMeta {
  secret: boolean;
  envVar?: string;
  defaultValue: string;
}

const SETTING_META: Record<SettingKey, SettingMeta> = {
  thecardapi_api_key: { secret: true, envVar: "THECARDAPI_API_KEY", defaultValue: "" },
  tradingcardapi_api_key: { secret: true, envVar: "TRADINGCARDAPI_API_KEY", defaultValue: "" },
  justtcg_api_key: { secret: true, envVar: "JUSTTCG_API_KEY", defaultValue: "" },
  compsniper_api_key: { secret: true, envVar: "COMPSNIPER_API_KEY", defaultValue: "" },
  gemrate_api_key: { secret: true, envVar: "GEMRATE_API_KEY", defaultValue: "" },
  serper_api_key: { secret: true, envVar: "SERPER_API_KEY", defaultValue: "" },
  gemini_api_key: { secret: true, envVar: "GEMINI_API_KEY", defaultValue: "" },
  openai_api_key: { secret: true, envVar: "OPENAI_API_KEY", defaultValue: "" },
  vision_ai_provider: { secret: false, defaultValue: "none" },
  vision_ai_api_key: { secret: true, defaultValue: "" },
  vision_ai_model: { secret: false, defaultValue: "" },
  vision_ai_base_url: { secret: false, defaultValue: "" },
  thecardapi_platform: { secret: false, defaultValue: "all" },
  auto_price_snapshot: { secret: false, defaultValue: "true" },
  daily_price_sync_enabled: { secret: false, defaultValue: "true" },
  notify_weekly_digest_enabled: { secret: false, defaultValue: "true" },
  notify_hygiene_alerts_enabled: { secret: false, defaultValue: "true" },
  notify_ath_alerts_enabled: { secret: false, defaultValue: "true" },
  notify_min_card_value_dollars: { secret: false, defaultValue: "5" },
  notify_price_pop_percent: { secret: false, defaultValue: "25" },
  notify_price_drop_percent: { secret: false, defaultValue: "15" },
  notify_stale_days: { secret: false, defaultValue: "30" },
  notify_discord_webhook_url: { secret: false, defaultValue: "" },
  notify_ntfy_topic_url: { secret: false, defaultValue: "" },
  notify_pushover_user_key: { secret: true, defaultValue: "" },
  notify_pushover_api_token: { secret: true, defaultValue: "" },
  last_price_sync_at: { secret: false, defaultValue: "" },
  last_price_sync_summary: { secret: false, defaultValue: "" },
  enabled_categories: { secret: false, defaultValue: "" },
  custom_categories: { secret: false, defaultValue: "" },
};

export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) {
    return `••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function getEffectiveSetting(
  db: WaxlyDb,
  key: SettingKey,
  userId: string = ""
): {
  value: string;
  source: "db" | "env" | "none";
} {
  const row = db
    .select()
    .from(appSettings)
    .where(and(eq(appSettings.userId, userId), eq(appSettings.key, key)))
    .get();
  if (row && row.value.trim().length > 0) {
    return { value: row.value.trim(), source: "db" };
  }

  const meta = SETTING_META[key];
  if (meta.envVar) {
    const envVal = process.env[meta.envVar]?.trim();
    if (envVal) {
      return { value: envVal, source: "env" };
    }
  }

  return { value: meta.defaultValue, source: "none" };
}

export function getPublicSettingsSnapshot(
  db: WaxlyDb,
  userId: string = ""
): PublicSettingsSnapshot {
  const rows = db.select().from(appSettings).where(eq(appSettings.userId, userId)).all();
  const byKey = new Map(rows.map((r) => [r.key, r.value]));

  function secretStatus(
    key:
      | "thecardapi_api_key"
      | "tradingcardapi_api_key"
      | "justtcg_api_key"
      | "compsniper_api_key"
      | "gemrate_api_key"
      | "serper_api_key"
      | "gemini_api_key"
      | "openai_api_key"
      | "vision_ai_api_key"
      | "notify_pushover_user_key"
      | "notify_pushover_api_token"
  ): SecretSettingStatus {
    const dbVal = byKey.get(key)?.trim();
    if (dbVal) {
      return { configured: true, masked: maskSecret(dbVal), source: "db" };
    }
    const envVar = SETTING_META[key].envVar;
    const envVal = envVar ? process.env[envVar]?.trim() : undefined;
    if (envVal) {
      return { configured: true, masked: maskSecret(envVal), source: "env" };
    }
    return { configured: false, masked: "", source: "none" };
  }

  const platform = byKey.get("thecardapi_platform");
  const validPlatform =
    platform === "ebay" || platform === "tcgplayer" || platform === "all" ? platform : "all";

  const autoSnapshot = byKey.get("auto_price_snapshot");
  const validAutoSnapshot = autoSnapshot === "false" ? "false" : "true";

  const dailySync = byKey.get("daily_price_sync_enabled");
  const validDailySync = dailySync === "false" ? "false" : "true";

  const weeklyDigest = byKey.get("notify_weekly_digest_enabled");
  const validWeeklyDigest = weeklyDigest === "false" ? "false" : "true";

  return {
    thecardapi_api_key: secretStatus("thecardapi_api_key"),
    tradingcardapi_api_key: secretStatus("tradingcardapi_api_key"),
    justtcg_api_key: secretStatus("justtcg_api_key"),
    compsniper_api_key: secretStatus("compsniper_api_key"),
    gemrate_api_key: secretStatus("gemrate_api_key"),
    serper_api_key: secretStatus("serper_api_key"),
    gemini_api_key: secretStatus("gemini_api_key"),
    openai_api_key: secretStatus("openai_api_key"),
    vision_ai_provider: byKey.get("vision_ai_provider") ?? "none",
    vision_ai_api_key: secretStatus("vision_ai_api_key"),
    vision_ai_model: byKey.get("vision_ai_model") ?? "",
    vision_ai_base_url: byKey.get("vision_ai_base_url") ?? "",
    thecardapi_platform: validPlatform,
    auto_price_snapshot: validAutoSnapshot,
    daily_price_sync_enabled: validDailySync,
    notify_weekly_digest_enabled: validWeeklyDigest,
    notify_hygiene_alerts_enabled:
      byKey.get("notify_hygiene_alerts_enabled") === "false" ? "false" : "true",
    notify_ath_alerts_enabled:
      byKey.get("notify_ath_alerts_enabled") === "false" ? "false" : "true",
    notify_min_card_value_dollars: byKey.get("notify_min_card_value_dollars") ?? "5",
    notify_price_pop_percent: byKey.get("notify_price_pop_percent") ?? "25",
    notify_price_drop_percent: byKey.get("notify_price_drop_percent") ?? "15",
    notify_stale_days: byKey.get("notify_stale_days") ?? "30",
    notify_discord_webhook_url: byKey.get("notify_discord_webhook_url") ?? "",
    notify_ntfy_topic_url: byKey.get("notify_ntfy_topic_url") ?? "",
    notify_pushover_user_key: secretStatus("notify_pushover_user_key"),
    notify_pushover_api_token: secretStatus("notify_pushover_api_token"),
    last_price_sync_at: byKey.get("last_price_sync_at") ?? "",
    last_price_sync_summary: byKey.get("last_price_sync_summary") ?? "",
    enabled_categories: byKey.get("enabled_categories") ?? "",
    custom_categories: byKey.get("custom_categories") ?? "",
  };
}

export function upsertSettings(
  db: WaxlyDb,
  updates: Partial<Record<SettingKey, string>>,
  userId: string = ""
): PublicSettingsSnapshot {
  const now = Date.now();

  db.transaction((tx) => {
    for (const [key, rawValue] of Object.entries(updates)) {
      if (rawValue === undefined) continue;
      const trimmed = rawValue.trim();
      if (trimmed === "") {
        tx.delete(appSettings)
          .where(and(eq(appSettings.userId, userId), eq(appSettings.key, key)))
          .run();
      } else {
        tx.insert(appSettings)
          .values({ userId, key, value: trimmed, updatedAt: now })
          .onConflictDoUpdate({
            target: [appSettings.userId, appSettings.key],
            set: { value: trimmed, updatedAt: now },
          })
          .run();
      }
    }
  });

  return getPublicSettingsSnapshot(db, userId);
}

export interface NotificationPreferences {
  weeklyDigestEnabled: boolean;
  hygieneAlertsEnabled: boolean;
  athAlertsEnabled: boolean;
  minCardValueCents: number;
  pricePopPercent: number;
  priceDropPercent: number;
  staleDays: number;
}

/** Reads the user's configured notification alert thresholds with safe defaults. */
export function getNotificationPreferences(
  db: WaxlyDb,
  userId: string = ""
): NotificationPreferences {
  const weeklyEnabled = getEffectiveSetting(db, "notify_weekly_digest_enabled", userId).value;
  const hygieneEnabled = getEffectiveSetting(db, "notify_hygiene_alerts_enabled", userId).value;
  const athEnabled = getEffectiveSetting(db, "notify_ath_alerts_enabled", userId).value;
  const minValRaw = Number.parseInt(
    getEffectiveSetting(db, "notify_min_card_value_dollars", userId).value,
    10
  );
  const popRaw = Number.parseInt(
    getEffectiveSetting(db, "notify_price_pop_percent", userId).value,
    10
  );
  const dropRaw = Number.parseInt(
    getEffectiveSetting(db, "notify_price_drop_percent", userId).value,
    10
  );
  const staleRaw = Number.parseInt(getEffectiveSetting(db, "notify_stale_days", userId).value, 10);

  return {
    weeklyDigestEnabled: weeklyEnabled !== "false",
    hygieneAlertsEnabled: hygieneEnabled !== "false",
    athAlertsEnabled: athEnabled !== "false",
    minCardValueCents:
      Number.isFinite(minValRaw) && minValRaw >= 0 ? minValRaw * 100 : 500,
    pricePopPercent: Number.isFinite(popRaw) && popRaw >= 1 ? popRaw : 25,
    priceDropPercent: Number.isFinite(dropRaw) && dropRaw >= 1 ? dropRaw : 15,
    staleDays: Number.isFinite(staleRaw) && staleRaw >= 1 ? staleRaw : 30,
  };
}
