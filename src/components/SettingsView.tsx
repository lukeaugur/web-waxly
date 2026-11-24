"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import {
  TRACKED_FEATURE_LABELS,
  TRACKED_FEATURES,
  type FeatureUsageCounts,
} from "@/lib/usageStats";
import { AppShell } from "./AppShell";
import { BackupRestoreSection } from "./BackupRestoreSection";
import { SetCatalogManager } from "./SetCatalogManager";

interface SettingsViewProps {
  initialSettings: PublicSettingsSnapshot;
  usageStats?: FeatureUsageCounts;
}

function SecretKeyInput({
  label,
  toggleAriaLabel,
  value,
  onChange,
  placeholder,
  compact = false,
}: {
  label: string;
  toggleAriaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  compact?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative flex-1">
      <input
        type={visible ? "text" : "password"}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-xl border border-zinc-800 bg-zinc-900 ${
          compact ? "px-3 py-2 pr-9" : "px-3.5 py-2 pr-10"
        } text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none`}
      />
      <button
        type="button"
        aria-label={toggleAriaLabel ?? (visible ? `Hide ${label}` : `Show ${label}`)}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function SettingsView({ initialSettings, usageStats }: SettingsViewProps) {
  const [settings, setSettings] = useState<PublicSettingsSnapshot>(initialSettings);

  // Secret key inputs (kept blank unless user types a new key)
  const [theCardApiKey, setTheCardApiKey] = useState("");
  const [tradingCardApiKey, setTradingCardApiKey] = useState("");
  const [justTcgApiKey, setJustTcgApiKey] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [platform, setPlatform] = useState<"all" | "ebay" | "tcgplayer">(
    initialSettings.thecardapi_platform
  );
  const [customPricingApiUrl, setCustomPricingApiUrl] = useState<string>(
    initialSettings.custom_pricing_api_url ?? ""
  );
  const [autoSnapshot, setAutoSnapshot] = useState<"true" | "false">(
    initialSettings.auto_price_snapshot
  );
  const [dailySyncEnabled, setDailySyncEnabled] = useState<"true" | "false">(
    initialSettings.daily_price_sync_enabled
  );
  const [feePercent, setFeePercent] = useState<string>(
    initialSettings.liquidation_fee_percent ?? "13.25"
  );
  const [shippingCents, setShippingCents] = useState<string>(
    initialSettings.liquidation_shipping_cents ?? "150"
  );

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testingTradingCardApi, setTestingTradingCardApi] = useState(false);
  const [testingJustTcg, setTestingJustTcg] = useState(false);
  const [syncingPrices, setSyncingPrices] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [tradingCardApiTestResult, setTradingCardApiTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [justTcgTestResult, setJustTcgTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function savePatch(
    patch: Record<string, string>,
    label: string,
    clearInput?: () => void
  ) {
    setSavingKey(label);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as {
        settings?: PublicSettingsSnapshot;
        error?: string;
      };
      if (!res.ok || !data.settings) {
        setStatusMessage({ type: "error", text: data.error || "Failed to save configuration." });
        return;
      }
      setSettings(data.settings);
      clearInput?.();
      setStatusMessage({ type: "success", text: `${label} saved.` });
    } catch {
      setStatusMessage({ type: "error", text: "Network error while saving configuration." });
    } finally {
      setSavingKey(null);
    }
  }

  async function handleTestTradingCardApi() {
    setTestingTradingCardApi(true);
    setTradingCardApiTestResult(null);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "tradingcardapi",
          apiKey: tradingCardApiKey.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
      };
      setTradingCardApiTestResult({
        ok: Boolean(res.ok && data.ok),
        message: res.ok && data.ok ? data.message || "Connected" : data.error || "Connection test failed.",
      });
    } catch {
      setTradingCardApiTestResult({ ok: false, message: "Could not reach /api/settings/test." });
    } finally {
      setTestingTradingCardApi(false);
    }
  }

  async function handleTestJustTcg() {
    setTestingJustTcg(true);
    setJustTcgTestResult(null);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "justtcg",
          apiKey: justTcgApiKey.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        setJustTcgTestResult({ ok: true, message: data.message || "Connected." });
      } else {
        setJustTcgTestResult({ ok: false, message: data.error || "Connection test failed." });
      }
    } catch {
      setJustTcgTestResult({ ok: false, message: "Could not reach /api/settings/test." });
    } finally {
      setTestingJustTcg(false);
    }
  }

  async function handleSyncNow() {
    setSyncingPrices(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/pricing/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const data = (await res.json()) as {
        summary?: { updated: number; skipped: number; failed: number };
        settings?: PublicSettingsSnapshot;
        error?: string;
      };
      if (!res.ok || !data.summary) {
        setStatusMessage({ type: "error", text: data.error || "Price sync failed." });
        return;
      }
      if (data.settings) {
        setSettings(data.settings);
      }
      setStatusMessage({
        type: "success",
        text: `Price sync complete: ${data.summary.updated} updated, ${data.summary.skipped} skipped.`,
      });
    } catch {
      setStatusMessage({ type: "error", text: "Network error during price sync." });
    } finally {
      setSyncingPrices(false);
    }
  }

  async function handleTestTheCardApi() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "thecardapi",
          apiKey: theCardApiKey.trim() || undefined,
          customUrl: customPricingApiUrl.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
        rateLimitRemaining?: number | null;
      };
      if (res.ok && data.ok) {
        const quotaText =
          data.rateLimitRemaining !== null && data.rateLimitRemaining !== undefined
            ? ` (${data.rateLimitRemaining.toLocaleString()} daily rows remaining)`
            : "";
        setTestResult({
          ok: true,
          message: `${data.message || "Connected"}${quotaText}`,
        });
      } else {
        setTestResult({
          ok: false,
          message: data.error || "Connection test failed.",
        });
      }
    } catch {
      setTestResult({ ok: false, message: "Could not reach /api/settings/test." });
    } finally {
      setTesting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-white">Configuration</h2>
            <p className="text-sm text-zinc-400">
              Manage API keys for live card pricing, AI scanner providers, and local vault preferences.
            </p>
          </div>
          {statusMessage && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2 text-sm font-medium ${
                statusMessage.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {statusMessage.text}
            </div>
          )}
        </div>

        {/* Section 1: API Keys */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-xl">
          <div className="mb-5 flex items-center gap-2.5 border-b border-zinc-800 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-300">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">API Keys</h3>
              <p className="text-xs text-zinc-400">
                Keys are stored locally in your SQLite vault (`data/waxly.db`) and never exposed to the browser.
              </p>
            </div>
          </div>

          <div className="space-y-5">
            {/* The Card API */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-white">The Card API</h4>
                    {settings.thecardapi_api_key.configured ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Connected ({settings.thecardapi_api_key.masked})
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
                        Not Configured
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Enables live sold comps &amp; median market pricing across eBay, TCGplayer, and auction houses.
                  </p>
                </div>

                <a
                  href="https://www.thecardapi.com/pricing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:border-amber-400 hover:bg-amber-400/20"
                >
                  Get API Key (Free Tier)
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <SecretKeyInput
                  label="The Card API Key"
                  value={theCardApiKey}
                  onChange={setTheCardApiKey}
                  placeholder={
                    settings.thecardapi_api_key.configured
                      ? `Saved: ${settings.thecardapi_api_key.masked} — paste new key to replace`
                      : "Paste your The Card API key (e.g. tca_...)"
                  }
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!theCardApiKey.trim() || savingKey !== null}
                    onClick={() =>
                      savePatch({ thecardapi_api_key: theCardApiKey.trim() }, "The Card API Key", () =>
                        setTheCardApiKey("")
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    Save Key
                  </button>

                  <button
                    type="button"
                    disabled={
                      testing ||
                      (!theCardApiKey.trim() &&
                        !settings.thecardapi_api_key.configured &&
                        !customPricingApiUrl.trim())
                    }
                    onClick={handleTestTheCardApi}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {testing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <PlugZap className="h-4 w-4 text-amber-300" />
                    )}
                    Test Connection
                  </button>

                  {settings.thecardapi_api_key.configured &&
                    settings.thecardapi_api_key.source === "db" && (
                      <button
                        type="button"
                        aria-label="Clear The Card API key"
                        disabled={savingKey !== null}
                        onClick={() =>
                          savePatch({ thecardapi_api_key: "" }, "The Card API Key", () =>
                            setTheCardApiKey("")
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-4 w-4" />
                        Clear
                      </button>
                    )}
                </div>
              </div>

              {testResult && (
                <div
                  className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                    testResult.ok
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  {testResult.message}
                </div>
              )}

              <div className="mt-4 border-t border-zinc-800/80 pt-4">
                <label
                  htmlFor="custom-pricing-api-url"
                  className="mb-1 block text-xs font-medium text-zinc-300"
                >
                  Custom Pricing Sidecar URL (Optional Override)
                </label>
                <p className="mb-2 text-[11px] text-zinc-500">
                  Point Waxly at a self-hosted pricing sidecar (e.g.,{" "}
                  <code>http://waxly-pricer:4000/v1/market/sales</code>) instead of{" "}
                  <code>thecardapi.com</code>.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    id="custom-pricing-api-url"
                    type="url"
                    value={customPricingApiUrl}
                    onChange={(e) => setCustomPricingApiUrl(e.target.value)}
                    placeholder="http://waxly-pricer:4000/v1/market/sales"
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingKey !== null}
                    onClick={() =>
                      savePatch(
                        { custom_pricing_api_url: customPricingApiUrl.trim() },
                        "Custom Pricing URL"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-sm font-semibold text-amber-300 transition hover:bg-amber-400/25 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    Save URL
                  </button>
                </div>
              </div>
            </div>

            {/* Trading Card API (Sports Set Directories & Checklists) */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-white">
                      Trading Card API (Sports Sets &amp; Checklists)
                    </h4>
                    {settings.tradingcardapi_api_key.configured ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Connected ({settings.tradingcardapi_api_key.masked})
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
                        Optional
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Powers Baseball, Basketball &amp; Football set directories and checklist downloads
                    in Local Set Catalog &amp; Master Set Completion.
                  </p>
                </div>

                <a
                  href="https://tradingcardapi.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:border-amber-400 hover:bg-amber-400/20"
                >
                  Get Trading Card API Key
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <SecretKeyInput
                  label="Trading Card API Key"
                  value={tradingCardApiKey}
                  onChange={setTradingCardApiKey}
                  placeholder={
                    settings.tradingcardapi_api_key.configured
                      ? `Saved: ${settings.tradingcardapi_api_key.masked} — paste new key to replace`
                      : "Paste your Trading Card API token..."
                  }
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!tradingCardApiKey.trim() || savingKey !== null}
                    onClick={() =>
                      savePatch(
                        { tradingcardapi_api_key: tradingCardApiKey.trim() },
                        "Trading Card API Key",
                        () => setTradingCardApiKey("")
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    Save Key
                  </button>

                  <button
                    type="button"
                    disabled={
                      testingTradingCardApi ||
                      (!tradingCardApiKey.trim() && !settings.tradingcardapi_api_key.configured)
                    }
                    onClick={handleTestTradingCardApi}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {testingTradingCardApi ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <PlugZap className="h-4 w-4 text-amber-300" />
                    )}
                    Test Connection
                  </button>

                  {settings.tradingcardapi_api_key.configured &&
                    settings.tradingcardapi_api_key.source === "db" && (
                      <button
                        type="button"
                        aria-label="Clear Trading Card API key"
                        disabled={savingKey !== null}
                        onClick={() =>
                          savePatch(
                            { tradingcardapi_api_key: "" },
                            "Trading Card API Key",
                            () => setTradingCardApiKey("")
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-4 w-4" />
                        Clear
                      </button>
                    )}
                </div>
              </div>

              {tradingCardApiTestResult && (
                <div
                  className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                    tradingCardApiTestResult.ok
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  {tradingCardApiTestResult.message}
                </div>
              )}
            </div>

            {/* JustTCG */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-white">JustTCG (Condition-Specific MTG &amp; TCGs)</h4>
                    {settings.justtcg_api_key.configured ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Connected ({settings.justtcg_api_key.masked})
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
                        Optional
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Adds condition-accurate pricing (NM/LP/MP/HP/DMG) &amp; foil variants for MTG during daily sync.
                  </p>
                </div>

                <a
                  href="https://justtcg.com/pricing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:border-amber-400 hover:bg-amber-400/20"
                >
                  Get JustTCG Key (Free Tier)
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <SecretKeyInput
                  label="JustTCG API Key"
                  value={justTcgApiKey}
                  onChange={setJustTcgApiKey}
                  placeholder={
                    settings.justtcg_api_key.configured
                      ? `Saved: ${settings.justtcg_api_key.masked} — paste new key to replace`
                      : "Paste your JustTCG API key..."
                  }
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!justTcgApiKey.trim() || savingKey !== null}
                    onClick={() =>
                      savePatch({ justtcg_api_key: justTcgApiKey.trim() }, "JustTCG API Key", () =>
                        setJustTcgApiKey("")
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    Save Key
                  </button>

                  <button
                    type="button"
                    disabled={
                      testingJustTcg || (!justTcgApiKey.trim() && !settings.justtcg_api_key.configured)
                    }
                    onClick={handleTestJustTcg}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {testingJustTcg ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <PlugZap className="h-4 w-4 text-amber-300" />
                    )}
                    Test Connection
                  </button>

                  {settings.justtcg_api_key.configured &&
                    settings.justtcg_api_key.source === "db" && (
                      <button
                        type="button"
                        aria-label="Clear JustTCG API key"
                        disabled={savingKey !== null}
                        onClick={() =>
                          savePatch({ justtcg_api_key: "" }, "JustTCG API Key", () =>
                            setJustTcgApiKey("")
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-4 w-4" />
                        Clear
                      </button>
                    )}
                </div>
              </div>

              {justTcgTestResult && (
                <div
                  className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                    justTcgTestResult.ok
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  {justTcgTestResult.message}
                </div>
              )}
            </div>

            {/* Scryfall Built-in */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/50 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-white">Scryfall (MTG Catalog &amp; Pricing)</h4>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Built-In • Active
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Used automatically for Magic: The Gathering card lookup and USD market values. No API key required.
                </p>
              </div>
            </div>

            {/* AI Vision Scanner Keys */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-300" />
                <h4 className="text-sm font-semibold text-white">
                  AI Vision Scanner Keys (Optional)
                </h4>
              </div>
              <p className="mb-4 text-xs text-zinc-400">
                Webcam scanning works locally with OCR &amp; slab barcodes by default. Add a Gemini or OpenAI key for higher-accuracy AI card identification.
              </p>

              <div className="grid gap-4 md:grid-cols-2">
                {/* Gemini */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-300">Google Gemini API Key</label>
                    <span className="text-[11px] text-zinc-400">
                      {settings.gemini_api_key.configured
                        ? `Saved (${settings.gemini_api_key.masked})`
                        : "Not set"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <SecretKeyInput
                      label="Gemini API Key"
                      toggleAriaLabel="Toggle Gemini key visibility"
                      value={geminiApiKey}
                      onChange={setGeminiApiKey}
                      placeholder="AIza..."
                      compact
                    />
                    <button
                      type="button"
                      disabled={!geminiApiKey.trim() || savingKey !== null}
                      onClick={() =>
                        savePatch({ gemini_api_key: geminiApiKey.trim() }, "Gemini API Key", () =>
                          setGeminiApiKey("")
                        )
                      }
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-50"
                    >
                      Save
                    </button>
                    {settings.gemini_api_key.configured && settings.gemini_api_key.source === "db" && (
                      <button
                        type="button"
                        aria-label="Clear Gemini API key"
                        onClick={() => savePatch({ gemini_api_key: "" }, "Gemini API Key")}
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-300 hover:bg-rose-500/20"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* OpenAI */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-300">OpenAI API Key</label>
                    <span className="text-[11px] text-zinc-400">
                      {settings.openai_api_key.configured
                        ? `Saved (${settings.openai_api_key.masked})`
                        : "Not set"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <SecretKeyInput
                      label="OpenAI API Key"
                      toggleAriaLabel="Toggle OpenAI key visibility"
                      value={openaiApiKey}
                      onChange={setOpenaiApiKey}
                      placeholder="sk-..."
                      compact
                    />
                    <button
                      type="button"
                      disabled={!openaiApiKey.trim() || savingKey !== null}
                      onClick={() =>
                        savePatch({ openai_api_key: openaiApiKey.trim() }, "OpenAI API Key", () =>
                          setOpenaiApiKey("")
                        )
                      }
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-50"
                    >
                      Save
                    </button>
                    {settings.openai_api_key.configured && settings.openai_api_key.source === "db" && (
                      <button
                        type="button"
                        aria-label="Clear OpenAI API key"
                        onClick={() => savePatch({ openai_api_key: "" }, "OpenAI API Key")}
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-300 hover:bg-rose-500/20"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Pricing & Lookup Preferences */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-xl">
          <div className="mb-5 flex items-center gap-2.5 border-b border-zinc-800 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-300">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Pricing &amp; Lookup Preferences</h3>
              <p className="text-xs text-zinc-400">
                Customize how Waxly queries sold comps and records market value updates.
              </p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <div>
              <label
                htmlFor="thecardapi-platform"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Preferred Marketplace Filter (The Card API)
              </label>
              <select
                id="thecardapi-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as "all" | "ebay" | "tcgplayer")}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-400/60 focus:outline-none"
              >
                <option value="all">All Marketplaces (eBay, TCGplayer, Auctions)</option>
                <option value="ebay">eBay Only</option>
                <option value="tcgplayer">TCGplayer Only</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="auto-price-snapshot"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Record Price Snapshot on Update
              </label>
              <select
                id="auto-price-snapshot"
                value={autoSnapshot}
                onChange={(e) => setAutoSnapshot(e.target.value as "true" | "false")}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-400/60 focus:outline-none"
              >
                <option value="true">Enabled (Recommended)</option>
                <option value="false">Disabled</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="daily-price-sync"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Daily Price Database Sync
              </label>
              <select
                id="daily-price-sync"
                value={dailySyncEnabled}
                onChange={(e) => setDailySyncEnabled(e.target.value as "true" | "false")}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-400/60 focus:outline-none"
              >
                <option value="true">Enabled (Runs every 24h)</option>
                <option value="false">Disabled (Manual only)</option>
              </select>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-4">
            <div className="text-xs text-zinc-400">
              {settings.last_price_sync_at ? (
                <>
                  Last sync:{" "}
                  <span className="text-zinc-200">
                    {new Date(settings.last_price_sync_at).toLocaleString()}
                  </span>
                  {settings.last_price_sync_summary && (
                    <span className="ml-1.5 text-emerald-300">
                      ({settings.last_price_sync_summary})
                    </span>
                  )}
                </>
              ) : (
                "No daily sync has run yet."
              )}
            </div>

            <div className="grid gap-4 border-t border-zinc-800/80 pt-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Net Liquidation Fee (%)
                </label>
                <input
                  value={feePercent}
                  onChange={(e) => setFeePercent(e.target.value)}
                  aria-label="Net Liquidation Fee Percent"
                  placeholder="13.25"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Marketplace fee % (e.g., eBay ~13.25%, TCGplayer ~12.75%).
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Shipping &amp; Supplies per Sale (cents)
                </label>
                <input
                  value={shippingCents}
                  onChange={(e) => setShippingCents(e.target.value)}
                  aria-label="Shipping Cost Cents"
                  placeholder="150"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Default 150 cents ($1.50) per card/lot sold.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={syncingPrices}
                onClick={handleSyncNow}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
              >
                {syncingPrices ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {syncingPrices ? "Syncing..." : "Sync All Cards Now"}
              </button>

              <button
                type="button"
                disabled={savingKey !== null}
                onClick={() =>
                  savePatch(
                    {
                      thecardapi_platform: platform,
                      auto_price_snapshot: autoSnapshot,
                      daily_price_sync_enabled: dailySyncEnabled,
                      liquidation_fee_percent: feePercent.trim() || "13.25",
                      liquidation_shipping_cents: shippingCents.trim() || "150",
                    },
                    "Preferences"
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-300 transition hover:bg-amber-400/25 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                Save Preferences
              </button>
            </div>
          </div>
        </section>

        <SetCatalogManager />

        <BackupRestoreSection />

        {usageStats && (
          <section
            aria-label="Local Feature Usage"
            className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-6"
          >
            <h3 className="text-base font-semibold text-white">Local Feature Usage</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Private local counters showing which capture and workflow tools you use most.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-5">
              {TRACKED_FEATURES.map((key) => (
                <div
                  key={key}
                  className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3"
                >
                  <p className="text-[11px] text-zinc-400">{TRACKED_FEATURE_LABELS[key]}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-amber-300">
                    {usageStats[key]}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
