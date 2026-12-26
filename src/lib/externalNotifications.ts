import type { WaxlyDb } from "@/db";
import { fetchWithTimeout } from "./http";
import { logger } from "./logger";
import { getEffectiveSetting } from "./settings";

export interface ExternalAlertPayload {
  title: string;
  message: string;
  severity?: "info" | "positive" | "warning";
}

export interface ExternalDispatchResult {
  sentChannels: Array<"discord" | "ntfy" | "pushover">;
  errors: string[];
}

export function isValidNotificationWebhookUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    // Block cloud metadata, unspecified, and link-local SSRF targets
    if (
      host === "0.0.0.0" ||
      host === "::" ||
      host === "169.254.169.254" ||
      host === "metadata.google.internal" ||
      host.startsWith("169.254.") ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("::ffff:")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function formatSummaryText(items: ExternalAlertPayload[]): { title: string; body: string } {
  if (items.length === 1) {
    return { title: `Waxly: ${items[0].title}`, body: items[0].message };
  }
  const preview = items
    .slice(0, 5)
    .map((item) => `• ${item.title}`)
    .join("\n");
  const suffix = items.length > 5 ? `\n…and ${items.length - 5} more alert(s).` : "";
  return {
    title: `Waxly: ${items.length} new vault alert(s)`,
    body: `${preview}${suffix}`,
  };
}

/**
 * Dispatches new alert summaries to configured Discord, ntfy, and Pushover channels.
 * All requests are bounded by a 4s timeout and never throw into caller workflows.
 */
export async function dispatchExternalNotifications(
  db: WaxlyDb,
  userId: string,
  items: ExternalAlertPayload[],
  fetchFn: typeof fetch = fetch
): Promise<ExternalDispatchResult> {
  if (items.length === 0) {
    return { sentChannels: [], errors: [] };
  }

  const discordUrl = getEffectiveSetting(db, "notify_discord_webhook_url", userId).value.trim();
  const ntfyUrl = getEffectiveSetting(db, "notify_ntfy_topic_url", userId).value.trim();
  const pushoverUser = getEffectiveSetting(db, "notify_pushover_user_key", userId).value.trim();
  const pushoverToken = getEffectiveSetting(db, "notify_pushover_api_token", userId).value.trim();

  const { title, body } = formatSummaryText(items);
  const sentChannels: ExternalDispatchResult["sentChannels"] = [];
  const errors: string[] = [];

  if (discordUrl && isValidNotificationWebhookUrl(discordUrl)) {
    try {
      const res = await fetchWithTimeout(discordUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embeds: [
            {
              title,
              description: body,
              color: 0xfbbf24,
            },
          ],
        }),
        timeoutMs: 4000,
        fetchFn,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      sentChannels.push("discord");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Discord error";
      errors.push(`Discord: ${msg}`);
      logger.error("externalNotifications", "Discord dispatch failed", err);
    }
  }

  if (ntfyUrl && isValidNotificationWebhookUrl(ntfyUrl)) {
    try {
      const res = await fetchWithTimeout(ntfyUrl, {
        method: "POST",
        headers: {
          Title: title,
          Tags: "waxly,sparkles",
        },
        body,
        timeoutMs: 4000,
        fetchFn,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      sentChannels.push("ntfy");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "ntfy error";
      errors.push(`ntfy: ${msg}`);
      logger.error("externalNotifications", "ntfy dispatch failed", err);
    }
  }

  if (pushoverUser && pushoverToken) {
    try {
      const res = await fetchWithTimeout("https://api.pushover.net/1/messages.json", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          token: pushoverToken,
          user: pushoverUser,
          title,
          message: body,
        }).toString(),
        timeoutMs: 4000,
        fetchFn,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      sentChannels.push("pushover");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Pushover error";
      errors.push(`Pushover: ${msg}`);
      logger.error("externalNotifications", "Pushover dispatch failed", err);
    }
  }

  return { sentChannels, errors };
}
