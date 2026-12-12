"use client";

import { useState } from "react";
import { Bell, Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import type { SettingKey } from "@/lib/validation";

interface NotificationsSettingsSectionProps {
  settings?: PublicSettingsSnapshot;
  notifyWeeklyDigest: "true" | "false";
  notifyHygieneAlerts: "true" | "false";
  notifyAthAlerts: "true" | "false";
  notifyMinCardValueDollars: string;
  notifyPopPercent: string;
  notifyDropPercent: string;
  notifyStaleDays: string;
  savingKey: string | null;
  onNotifyWeeklyDigestChange: (value: "true" | "false") => void;
  onNotifyHygieneAlertsChange: (value: "true" | "false") => void;
  onNotifyAthAlertsChange: (value: "true" | "false") => void;
  onNotifyMinCardValueDollarsChange: (value: string) => void;
  onNotifyPopPercentChange: (value: string) => void;
  onNotifyDropPercentChange: (value: string) => void;
  onNotifyStaleDaysChange: (value: string) => void;
  onSaveNotificationSettings: (extraPatch?: Partial<Record<SettingKey, string>>) => void;
}

/** Dedicated Configuration section for user alert thresholds and Weekly Vault Reports. */
export function NotificationsSettingsSection({
  settings,
  notifyWeeklyDigest,
  notifyHygieneAlerts,
  notifyAthAlerts,
  notifyMinCardValueDollars,
  notifyPopPercent,
  notifyDropPercent,
  notifyStaleDays,
  savingKey,
  onNotifyWeeklyDigestChange,
  onNotifyHygieneAlertsChange,
  onNotifyAthAlertsChange,
  onNotifyMinCardValueDollarsChange,
  onNotifyPopPercentChange,
  onNotifyDropPercentChange,
  onNotifyStaleDaysChange,
  onSaveNotificationSettings,
}: NotificationsSettingsSectionProps) {
  const [discordUrl, setDiscordUrl] = useState(settings?.notify_discord_webhook_url ?? "");
  const [ntfyUrl, setNtfyUrl] = useState(settings?.notify_ntfy_topic_url ?? "");
  const [pushoverUser, setPushoverUser] = useState("");
  const [pushoverToken, setPushoverToken] = useState("");
  const [testingChannels, setTestingChannels] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleTestChannels() {
    setTestingChannels(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/notifications/test", { method: "POST" });
      const data = (await res.json()) as {
        sentChannels?: string[];
        errors?: string[];
        error?: string;
      };
      if (!res.ok) {
        setTestResult({ ok: false, text: data.error ?? "Test dispatch failed." });
        return;
      }
      const sent = data.sentChannels?.join(", ") || "none";
      const errNote = data.errors?.length ? ` (${data.errors.join("; ")})` : "";
      setTestResult({
        ok: (data.sentChannels?.length ?? 0) > 0,
        text: `Sent test alert to: ${sent}${errNote}`,
      });
    } catch {
      setTestResult({ ok: false, text: "Network error sending test alert." });
    } finally {
      setTestingChannels(false);
    }
  }
  return (
    <Card>
      <CardHeader className="border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-input bg-background text-foreground/90">
            <Bell className="h-4 w-4 text-amber-500" />
          </div>
          <div>
            <CardTitle>Alerts &amp; Notification Thresholds</CardTitle>
            <CardDescription>
              Control which price movement, hygiene, and weekly report alerts appear in Notifications.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="notify-weekly-digest"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Weekly Vault Report
          </label>
          <select
            id="notify-weekly-digest"
            aria-label="Weekly Vault Report"
            value={notifyWeeklyDigest}
            onChange={(e) => onNotifyWeeklyDigestChange(e.target.value as "true" | "false")}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            7-day portfolio summary generated once per week.
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-pop-percent"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Price Pop Alert (%)
          </label>
          <input
            id="notify-pop-percent"
            value={notifyPopPercent}
            onChange={(e) => onNotifyPopPercentChange(e.target.value)}
            aria-label="Price Pop Alert Percent"
            placeholder="25"
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Alert when a card rises by this % in 7 days (1–500%).
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-drop-percent"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Steady Drop Alert (%)
          </label>
          <input
            id="notify-drop-percent"
            value={notifyDropPercent}
            onChange={(e) => onNotifyDropPercentChange(e.target.value)}
            aria-label="Steady Drop Alert Percent"
            placeholder="15"
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Alert when 7D average drops below 30D average by this % (1–99%).
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-stale-days"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Stale Sync Alert (Days)
          </label>
          <input
            id="notify-stale-days"
            value={notifyStaleDays}
            onChange={(e) => onNotifyStaleDaysChange(e.target.value)}
            aria-label="Stale Sync Alert Days"
            placeholder="30"
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Flag cards not synced within this many days (1–365).
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-hygiene-alerts"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Vault Hygiene Summaries
          </label>
          <select
            id="notify-hygiene-alerts"
            aria-label="Vault Hygiene Summaries"
            value={notifyHygieneAlerts}
            onChange={(e) => onNotifyHygieneAlertsChange(e.target.value as "true" | "false")}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            <option value="true">Enabled (1 summary/week)</option>
            <option value="false">Muted</option>
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            Consolidated weekly missing-value &amp; stale-sync summaries.
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-ath-alerts"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            All-Time High Alerts
          </label>
          <select
            id="notify-ath-alerts"
            aria-label="All-Time High Alerts"
            value={notifyAthAlerts}
            onChange={(e) => onNotifyAthAlertsChange(e.target.value as "true" | "false")}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            <option value="true">Enabled</option>
            <option value="false">Muted</option>
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            Notify when high-confidence sold comps hit a new ATH.
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-min-card-value"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Min Card Value ($)
          </label>
          <input
            id="notify-min-card-value"
            value={notifyMinCardValueDollars}
            onChange={(e) => onNotifyMinCardValueDollarsChange(e.target.value)}
            aria-label="Minimum Card Value Dollars"
            placeholder="5"
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Ignore price/ATH alerts for cards under this dollar value ($0–$1000).
          </p>
        </div>
      </div>

      <div className="mt-6 border-t border-border pt-5">
        <h4 className="text-sm font-semibold text-foreground">
          External Notification Channels (Optional)
        </h4>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Forward new price pops, drops, and weekly digests to Discord, ntfy.sh, or Pushover.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="notify-discord-url"
              className="mb-1.5 block text-xs font-medium text-foreground/90"
            >
              Discord Webhook URL
            </label>
            <input
              id="notify-discord-url"
              value={discordUrl}
              onChange={(e) => setDiscordUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="notify-ntfy-url"
              className="mb-1.5 block text-xs font-medium text-foreground/90"
            >
              ntfy.sh Topic URL
            </label>
            <input
              id="notify-ntfy-url"
              value={ntfyUrl}
              onChange={(e) => setNtfyUrl(e.target.value)}
              placeholder="https://ntfy.sh/my-waxly-alerts"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="notify-pushover-user"
                className="text-xs font-medium text-foreground/90"
              >
                Pushover User Key
              </label>
              {settings?.notify_pushover_user_key.configured && (
                <span className="text-xs text-muted-foreground">
                  Saved ({settings.notify_pushover_user_key.masked})
                </span>
              )}
            </div>
            <input
              id="notify-pushover-user"
              type="password"
              value={pushoverUser}
              onChange={(e) => setPushoverUser(e.target.value)}
              placeholder="Enter new user key to update"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="notify-pushover-token"
                className="text-xs font-medium text-foreground/90"
              >
                Pushover API Token
              </label>
              {settings?.notify_pushover_api_token.configured && (
                <span className="text-xs text-muted-foreground">
                  Saved ({settings.notify_pushover_api_token.masked})
                </span>
              )}
            </div>
            <input
              id="notify-pushover-token"
              type="password"
              value={pushoverToken}
              onChange={(e) => setPushoverToken(e.target.value)}
              placeholder="Enter new app token to update"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>
        </div>
      </div>

      {testResult && (
        <p
          className={`mt-4 rounded-xl border px-3 py-2 text-xs ${
            testResult.ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          }`}
        >
          {testResult.text}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          size="lg"
          disabled={savingKey !== null}
          onClick={() => {
            const extra: Partial<Record<SettingKey, string>> = {
              notify_discord_webhook_url: discordUrl.trim(),
              notify_ntfy_topic_url: ntfyUrl.trim(),
            };
            if (pushoverUser.trim()) extra.notify_pushover_user_key = pushoverUser.trim();
            if (pushoverToken.trim()) extra.notify_pushover_api_token = pushoverToken.trim();
            onSaveNotificationSettings(extra);
          }}
        >
          <Save className="h-4 w-4" />
          Save Alert Settings
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={testingChannels}
          onClick={() => void handleTestChannels()}
        >
          <Send className="h-4 w-4" />
          {testingChannels ? "Sending..." : "Send Test Alert"}
        </Button>
      </div>
      </CardContent>
    </Card>
  );
}
