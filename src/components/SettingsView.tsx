"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { runBackgroundJob } from "@/lib/pollJob";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import type { FeatureUsageCounts } from "@/lib/usageStats";
import type { SettingKey } from "@/lib/validation";
import {
  parseCustomCategoriesSetting,
  parseEnabledCategoriesSetting,
} from "@/lib/categories";
import { AppShell } from "./AppShell";
import { ApiKeysSection } from "./settings/ApiKeysSection";
import { CategoryOnboardingCard } from "./settings/CategoryOnboardingCard";
import { FeatureUsageSection } from "./settings/FeatureUsageSection";
import { McpTokensSection } from "./settings/McpTokensSection";
import { NotificationsSettingsSection } from "./settings/NotificationsSettingsSection";
import { PricingPreferencesSection } from "./settings/PricingPreferencesSection";
import { VisionAiKeysCard } from "./settings/VisionAiKeysCard";

interface SettingsViewProps {
  initialSettings: PublicSettingsSnapshot;
  usageStats?: FeatureUsageCounts;
  needsSetup?: boolean;
}

export function SettingsView({
  initialSettings,
  usageStats,
  needsSetup = false,
}: SettingsViewProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<PublicSettingsSnapshot>(initialSettings);
  const [platform, setPlatform] = useState<"all" | "ebay" | "tcgplayer">(
    initialSettings.thecardapi_platform
  );
  const [autoSnapshot, setAutoSnapshot] = useState<"true" | "false">(
    initialSettings.auto_price_snapshot
  );
  const [dailySyncEnabled, setDailySyncEnabled] = useState<"true" | "false">(
    initialSettings.daily_price_sync_enabled
  );
  const [notifyWeeklyDigest, setNotifyWeeklyDigest] = useState<"true" | "false">(
    initialSettings.notify_weekly_digest_enabled ?? "true"
  );
  const [notifyPopPercent, setNotifyPopPercent] = useState(
    initialSettings.notify_price_pop_percent ?? "25"
  );
  const [notifyDropPercent, setNotifyDropPercent] = useState(
    initialSettings.notify_price_drop_percent ?? "15"
  );
  const [notifyStaleDays, setNotifyStaleDays] = useState(initialSettings.notify_stale_days ?? "30");

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [syncingPrices, setSyncingPrices] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function savePatch(
    updates: Partial<Record<SettingKey, string>>,
    label: string,
    clearInput?: () => void
  ) {
    setSavingKey(label);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const data = (await res.json()) as { settings?: PublicSettingsSnapshot; error?: string };
      if (!res.ok || !data.settings) {
        setStatusMessage({ type: "error", text: data.error || `Failed to save ${label}.` });
        return;
      }
      setSettings(data.settings);
      clearInput?.();
      setStatusMessage({ type: "success", text: `${label} saved locally.` });
    } catch {
      setStatusMessage({ type: "error", text: "Network error saving settings." });
    } finally {
      setSavingKey(null);
    }
  }

  async function handleSyncNow() {
    setSyncingPrices(true);
    setStatusMessage(null);
    try {
      const summary = await runBackgroundJob<{
        updated: number;
        skipped: number;
        failed: number;
      }>("price_sync", { force: true });

      const settingsRes = await fetch("/api/settings").catch(() => null);
      if (settingsRes?.ok) {
        const sData = (await settingsRes.json()) as { settings?: PublicSettingsSnapshot };
        if (sData.settings) setSettings(sData.settings);
      }
      setStatusMessage({
        type: "success",
        text: `Price sync complete: ${summary.updated} updated, ${summary.skipped} skipped.`,
      });
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Network error during price sync.",
      });
    } finally {
      setSyncingPrices(false);
    }
  }

  return (
    <AppShell
      title="Configuration"
      subtitle="Manage pricing sources, AI scanner providers, and alert preferences"
      needsSetup={needsSetup}
      actions={
        <div
          role="status"
          aria-live="polite"
          className={
            statusMessage
              ? `rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  statusMessage.type === "success"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                }`
              : "sr-only"
          }
        >
          {statusMessage?.text ?? ""}
        </div>
      }
    >
      <Tabs defaultValue={needsSetup ? "games" : "pricing"} className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="pricing">Pricing</TabsTrigger>
          <TabsTrigger value="games">Games</TabsTrigger>
          <TabsTrigger value="scanner">AI Scanner</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          <TabsTrigger value="mcp">MCP / AI</TabsTrigger>
          {usageStats && <TabsTrigger value="usage">Usage</TabsTrigger>}
        </TabsList>

        {needsSetup && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
            <strong>Step 1:</strong> Select the TCGs, Sports, or Entertainment categories you
            collect below and click <strong>Save Active Games</strong> to unlock Collection,
            Scanning, and Binders.
          </div>
        )}

        <TabsContent value="pricing" className="space-y-5">
          <PricingPreferencesSection
            settings={settings}
            platform={platform}
            autoSnapshot={autoSnapshot}
            dailySyncEnabled={dailySyncEnabled}
            syncingPrices={syncingPrices}
            savingKey={savingKey}
            onPlatformChange={setPlatform}
            onAutoSnapshotChange={setAutoSnapshot}
            onDailySyncChange={setDailySyncEnabled}
            onSyncNow={handleSyncNow}
            onSavePreferences={() =>
              savePatch(
                {
                  thecardapi_platform: platform,
                  auto_price_snapshot: autoSnapshot,
                  daily_price_sync_enabled: dailySyncEnabled,
                },
                "Preferences"
              )
            }
          />
          <ApiKeysSection settings={settings} savingKey={savingKey} onSavePatch={savePatch} />
        </TabsContent>

        <TabsContent value="games">
          <CategoryOnboardingCard
            mode="settings"
            initialEnabled={parseEnabledCategoriesSetting(settings.enabled_categories)}
            initialCustomCategories={parseCustomCategoriesSetting(settings.custom_categories)}
            savingKey={savingKey}
            onSaveCategories={async (patch) => {
              await savePatch(patch, "Active Games");
              router.refresh();
            }}
          />
        </TabsContent>

        <TabsContent value="scanner">
          <VisionAiKeysCard
            settings={settings}
            savingKey={savingKey}
            onSaveKey={(patch, label, clear) => void savePatch(patch, label, clear)}
          />
        </TabsContent>

        <TabsContent value="alerts">
          <NotificationsSettingsSection
            settings={settings}
            notifyWeeklyDigest={notifyWeeklyDigest}
            notifyPopPercent={notifyPopPercent}
            notifyDropPercent={notifyDropPercent}
            notifyStaleDays={notifyStaleDays}
            savingKey={savingKey}
            onNotifyWeeklyDigestChange={setNotifyWeeklyDigest}
            onNotifyPopPercentChange={setNotifyPopPercent}
            onNotifyDropPercentChange={setNotifyDropPercent}
            onNotifyStaleDaysChange={setNotifyStaleDays}
            onSaveNotificationSettings={(extraPatch) =>
              savePatch(
                {
                  notify_weekly_digest_enabled: notifyWeeklyDigest,
                  notify_price_pop_percent: notifyPopPercent.trim() || "25",
                  notify_price_drop_percent: notifyDropPercent.trim() || "15",
                  notify_stale_days: notifyStaleDays.trim() || "30",
                  ...(extraPatch ?? {}),
                },
                "Alert Settings"
              )
            }
          />
        </TabsContent>

        {usageStats && (
          <TabsContent value="usage">
            <FeatureUsageSection usageStats={usageStats} />
          </TabsContent>
        )}

        <TabsContent value="mcp">
          <McpTokensSection />
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
