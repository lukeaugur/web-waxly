"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { LinkedAccountSummary } from "@/lib/betterAuth";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import type { FeatureUsageCounts } from "@/lib/usageConstants";
import type { SettingKey } from "@/lib/cardConstants";
import {
  parseCustomCategoriesSetting,
  parseEnabledCategoriesSetting,
} from "@/lib/cardConstants";
import { AppShell } from "./AppShell";
import { AccountSection } from "./settings/AccountSection";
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
  initialTab?: string;
  userName?: string;
  userEmail?: string;
  linkedAccounts?: LinkedAccountSummary[];
  googleEnabled?: boolean;
}

const VALID_SETTINGS_TABS = new Set([
  "pricing",
  "games",
  "scanner",
  "alerts",
  "mcp",
  "account",
  "usage",
]);

export function SettingsView({
  initialSettings,
  usageStats,
  needsSetup = false,
  initialTab,
  userName,
  userEmail,
  linkedAccounts,
  googleEnabled = false,
}: SettingsViewProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<PublicSettingsSnapshot>(initialSettings);
  const [searxngUrl, setSearxngUrl] = useState(initialSettings.searxng_url ?? "");
  const [autoSnapshot, setAutoSnapshot] = useState<"true" | "false">(
    initialSettings.auto_price_snapshot
  );
  const [dailySyncEnabled, setDailySyncEnabled] = useState<"true" | "false">(
    initialSettings.daily_price_sync_enabled
  );
  const [imageConfidenceThreshold, setImageConfidenceThreshold] = useState(
    initialSettings.image_confidence_threshold ?? "80"
  );
  const [pricingMinConfidence, setPricingMinConfidence] = useState<"low" | "medium" | "high">(
    initialSettings.pricing_min_confidence ?? "medium"
  );
  const [notifyWeeklyDigest, setNotifyWeeklyDigest] = useState<"true" | "false">(
    initialSettings.notify_weekly_digest_enabled ?? "true"
  );
  const [notifyHygieneAlerts, setNotifyHygieneAlerts] = useState<"true" | "false">(
    initialSettings.notify_hygiene_alerts_enabled ?? "true"
  );
  const [notifyAthAlerts, setNotifyAthAlerts] = useState<"true" | "false">(
    initialSettings.notify_ath_alerts_enabled ?? "true"
  );
  const [notifyMinCardValueDollars, setNotifyMinCardValueDollars] = useState(
    initialSettings.notify_min_card_value_dollars ?? "5"
  );
  const [notifyPopPercent, setNotifyPopPercent] = useState(
    initialSettings.notify_price_pop_percent ?? "25"
  );
  const [notifyDropPercent, setNotifyDropPercent] = useState(
    initialSettings.notify_price_drop_percent ?? "15"
  );
  const [notifyStaleDays, setNotifyStaleDays] = useState(initialSettings.notify_stale_days ?? "30");

  const [savingKey, setSavingKey] = useState<string | null>(null);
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

  return (
    <AppShell
      title="Configuration"
      subtitle="Manage games, pricing sources, AI scanner, alerts, and MCP access"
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
      <Tabs
        defaultValue={
          initialTab &&
          VALID_SETTINGS_TABS.has(initialTab) &&
          (initialTab !== "usage" || Boolean(usageStats))
            ? initialTab
            : needsSetup
              ? "games"
              : "pricing"
        }
        className="space-y-4"
      >
        <TabsList className="flex-wrap">
          <TabsTrigger value="pricing">Pricing</TabsTrigger>
          <TabsTrigger value="games">Games</TabsTrigger>
          <TabsTrigger value="scanner">AI Scanner</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          <TabsTrigger value="mcp">MCP / AI</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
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
            searxngUrl={searxngUrl}
            autoSnapshot={autoSnapshot}
            dailySyncEnabled={dailySyncEnabled}
            imageConfidenceThreshold={imageConfidenceThreshold}
            pricingMinConfidence={pricingMinConfidence}
            savingKey={savingKey}
            onSearxngUrlChange={setSearxngUrl}
            onAutoSnapshotChange={setAutoSnapshot}
            onDailySyncChange={setDailySyncEnabled}
            onImageConfidenceChange={setImageConfidenceThreshold}
            onPricingMinConfidenceChange={setPricingMinConfidence}
            onSavePreferences={() =>
              savePatch(
                {
                  searxng_url: searxngUrl,
                  auto_price_snapshot: autoSnapshot,
                  daily_price_sync_enabled: dailySyncEnabled,
                  image_confidence_threshold: imageConfidenceThreshold.trim() || "80",
                  pricing_min_confidence: pricingMinConfidence,
                },
                "Preferences"
              )
            }
          />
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
            notifyHygieneAlerts={notifyHygieneAlerts}
            notifyAthAlerts={notifyAthAlerts}
            notifyMinCardValueDollars={notifyMinCardValueDollars}
            notifyPopPercent={notifyPopPercent}
            notifyDropPercent={notifyDropPercent}
            notifyStaleDays={notifyStaleDays}
            savingKey={savingKey}
            onNotifyWeeklyDigestChange={setNotifyWeeklyDigest}
            onNotifyHygieneAlertsChange={setNotifyHygieneAlerts}
            onNotifyAthAlertsChange={setNotifyAthAlerts}
            onNotifyMinCardValueDollarsChange={setNotifyMinCardValueDollars}
            onNotifyPopPercentChange={setNotifyPopPercent}
            onNotifyDropPercentChange={setNotifyDropPercent}
            onNotifyStaleDaysChange={setNotifyStaleDays}
            onSaveNotificationSettings={(extraPatch) =>
              savePatch(
                {
                  notify_weekly_digest_enabled: notifyWeeklyDigest,
                  notify_hygiene_alerts_enabled: notifyHygieneAlerts,
                  notify_ath_alerts_enabled: notifyAthAlerts,
                  notify_min_card_value_dollars: notifyMinCardValueDollars.trim() || "5",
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

        <TabsContent value="account">
          <AccountSection
            userName={userName}
            userEmail={userEmail}
            linkedAccounts={linkedAccounts}
            googleEnabled={googleEnabled}
          />
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
