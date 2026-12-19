"use client";

import { useState } from "react";
import { Bell, ChevronDown, Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import type { SettingKey } from "@/lib/cardConstants";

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
  notifyMinCardValueDollars,
  notifyPopPercent,
  notifyDropPercent,
  savingKey,
  onNotifyWeeklyDigestChange,
  onNotifyHygieneAlertsChange,
  onNotifyMinCardValueDollarsChange,
  onNotifyPopPercentChange,
  onNotifyDropPercentChange,
  onSaveNotificationSettings,
}: NotificationsSettingsSectionProps) {
  const reportsEnabled: "true" | "false" =
    notifyWeeklyDigest === "true" || notifyHygieneAlerts === "true" ? "true" : "false";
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
            <CardTitle>Alert Thresholds</CardTitle>
            <CardDescription>
              Control which price movement, hygiene, and weekly report alerts appear in Alerts.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
            7-day spike threshold (includes New ATH badge).
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-drop-percent"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Price Drop Alert (%)
          </label>
          <input
            id="notify-drop-percent"
            value={notifyDropPercent}
            onChange={(e) => onNotifyDropPercentChange(e.target.value)}
            aria-label="Price Drop Alert Percent"
            placeholder="15"
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            7D avg drop vs. 30D baseline (1–99%).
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
            Set to $0 to track every card in your vault.
          </p>
        </div>

        <div>
          <label
            htmlFor="notify-reports-hygiene"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Reports &amp; Hygiene
          </label>
          <Select
            id="notify-reports-hygiene"
            aria-label="Reports & Hygiene"
            value={reportsEnabled}
            onChange={(e) => {
              const next = e.target.value as "true" | "false";
              onNotifyWeeklyDigestChange(next);
              onNotifyHygieneAlertsChange(next);
            }}
          >
            <option value="true">Enabled (weekly)</option>
            <option value="false">Muted</option>
          </Select>
          <p className="mt-1 text-xs text-muted-foreground">
            Weekly vault report plus consolidated missing-value / stale summaries.
          </p>
        </div>
      </div>

      <details className="group mt-6 rounded-xl border border-border bg-background/40">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-foreground">
          <span>
            External Alert Channels{" "}
            <span className="font-normal text-muted-foreground">(Optional)</span>
          </span>
          <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-border px-4 pb-4 pt-3">
          <p className="text-xs text-muted-foreground">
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
      </details>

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
