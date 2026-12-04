"use client";

import { Bell, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface NotificationsSettingsSectionProps {
  notifyWeeklyDigest: "true" | "false";
  notifyPopPercent: string;
  notifyDropPercent: string;
  notifyStaleDays: string;
  savingKey: string | null;
  onNotifyWeeklyDigestChange: (value: "true" | "false") => void;
  onNotifyPopPercentChange: (value: string) => void;
  onNotifyDropPercentChange: (value: string) => void;
  onNotifyStaleDaysChange: (value: string) => void;
  onSaveNotificationSettings: () => void;
}

/** Dedicated Configuration section for user alert thresholds and Weekly Vault Reports. */
export function NotificationsSettingsSection({
  notifyWeeklyDigest,
  notifyPopPercent,
  notifyDropPercent,
  notifyStaleDays,
  savingKey,
  onNotifyWeeklyDigestChange,
  onNotifyPopPercentChange,
  onNotifyDropPercentChange,
  onNotifyStaleDaysChange,
  onSaveNotificationSettings,
}: NotificationsSettingsSectionProps) {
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
      </div>

      <div className="mt-5">
        <Button
          type="button"
          size="lg"
          disabled={savingKey !== null}
          onClick={onSaveNotificationSettings}
        >
          <Save className="h-4 w-4" />
          Save Alert Settings
        </Button>
      </div>
      </CardContent>
    </Card>
  );
}
