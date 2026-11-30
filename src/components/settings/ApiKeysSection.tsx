"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, Loader2, PlugZap, Save, Trash2 } from "lucide-react";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import type { SettingKey } from "@/lib/validation";
import { SecretKeyInput } from "./SecretKeyInput";
import { VisionAiKeysCard } from "./VisionAiKeysCard";

interface TestResult {
  ok: boolean;
  message: string;
}

interface ApiKeysSectionProps {
  settings: PublicSettingsSnapshot;
  savingKey: string | null;
  onSavePatch: (
    updates: Partial<Record<SettingKey, string>>,
    label: string,
    clearInput?: () => void
  ) => Promise<void>;
}

export function ApiKeysSection({ settings, savingKey, onSavePatch }: ApiKeysSectionProps) {
  const [theCardApiKey, setTheCardApiKey] = useState("");
  const [tradingCardApiKey, setTradingCardApiKey] = useState("");
  const [justTcgApiKey, setJustTcgApiKey] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [customPricingApiUrl, setCustomPricingApiUrl] = useState(settings.custom_pricing_api_url);

  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult | null>>({});

  async function testProviderConnection(
    provider: "thecardapi" | "tradingcardapi" | "justtcg",
    payload: Record<string, string | undefined>
  ) {
    setTestingProvider(provider);
    setTestResults((prev) => ({ ...prev, [provider]: null }));
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, ...payload }),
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
        setTestResults((prev) => ({
          ...prev,
          [provider]: { ok: true, message: `${data.message || "Connected."}${quotaText}` },
        }));
      } else {
        setTestResults((prev) => ({
          ...prev,
          [provider]: { ok: false, message: data.error || "Connection test failed." },
        }));
      }
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [provider]: { ok: false, message: "Could not reach /api/settings/test." },
      }));
    } finally {
      setTestingProvider(null);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="mb-5 flex items-center gap-2.5 border-b border-border pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-300">
          <KeyRound className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">API Keys</h3>
          <p className="text-xs text-muted-foreground">
            Keys are stored locally in your SQLite vault (`data/waxly.db`) and never exposed to the browser.
          </p>
        </div>
      </div>

      <div className="space-y-5">
        {/* The Card API */}
        <div className="rounded-xl border border-border bg-background p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-foreground">The Card API</h4>
                {settings.thecardapi_api_key.configured ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected ({settings.thecardapi_api_key.masked})
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-input bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    Not Configured
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Enables live sold comps &amp; median market pricing across eBay, TCGplayer, and auction houses.
              </p>
            </div>

            <a
              href="https://www.thecardapi.com/pricing"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition hover:border-amber-400 hover:bg-amber-400/20 dark:text-amber-300"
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
                  void onSavePatch(
                    { thecardapi_api_key: theCardApiKey.trim() },
                    "The Card API Key",
                    () => setTheCardApiKey("")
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
                  testingProvider === "thecardapi" ||
                  (!theCardApiKey.trim() &&
                    !settings.thecardapi_api_key.configured &&
                    !customPricingApiUrl.trim())
                }
                onClick={() =>
                  void testProviderConnection("thecardapi", {
                    apiKey: theCardApiKey.trim() || undefined,
                    customUrl: customPricingApiUrl.trim() || undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-input bg-card px-3.5 py-2 text-sm font-medium text-foreground transition hover:border-amber-400/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testingProvider === "thecardapi" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlugZap className="h-4 w-4 text-amber-700 dark:text-amber-300" />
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
                      void onSavePatch({ thecardapi_api_key: "" }, "The Card API Key", () =>
                        setTheCardApiKey("")
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear
                  </button>
                )}
            </div>
          </div>

          {testResults.thecardapi && (
            <div
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                testResults.thecardapi.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              {testResults.thecardapi.message}
            </div>
          )}

          <div className="mt-4 border-t border-border pt-4">
            <label
              htmlFor="custom-pricing-api-url"
              className="mb-1 block text-xs font-medium text-foreground/90"
            >
              Custom Pricing Sidecar URL (Optional Override)
            </label>
            <p className="mb-2 text-[11px] text-muted-foreground">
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
                className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-amber-400/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={savingKey !== null}
                onClick={() =>
                  void onSavePatch(
                    { custom_pricing_api_url: customPricingApiUrl.trim() },
                    "Custom Pricing URL"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-sm font-semibold text-amber-700 transition hover:bg-amber-400/25 disabled:opacity-50 dark:text-amber-300"
              >
                <Save className="h-4 w-4" />
                Save URL
              </button>
            </div>
          </div>
        </div>

        {/* Trading Card API */}
        <div className="rounded-xl border border-border bg-background p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-foreground">
                  Trading Card API (Sports Sets &amp; Checklists)
                </h4>
                {settings.tradingcardapi_api_key.configured ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected ({settings.tradingcardapi_api_key.masked})
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-input bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    Optional
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Powers Baseball, Basketball &amp; Football set directories and checklist downloads in
                Local Set Catalog &amp; Master Set Completion.
              </p>
            </div>

            <a
              href="https://tradingcardapi.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition hover:border-amber-400 hover:bg-amber-400/20 dark:text-amber-300"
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
                  void onSavePatch(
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
                  testingProvider === "tradingcardapi" ||
                  (!tradingCardApiKey.trim() && !settings.tradingcardapi_api_key.configured)
                }
                onClick={() =>
                  void testProviderConnection("tradingcardapi", {
                    apiKey: tradingCardApiKey.trim() || undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-input bg-card px-3.5 py-2 text-sm font-medium text-foreground transition hover:border-amber-400/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testingProvider === "tradingcardapi" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlugZap className="h-4 w-4 text-amber-700 dark:text-amber-300" />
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
                      void onSavePatch(
                        { tradingcardapi_api_key: "" },
                        "Trading Card API Key",
                        () => setTradingCardApiKey("")
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear
                  </button>
                )}
            </div>
          </div>

          {testResults.tradingcardapi && (
            <div
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                testResults.tradingcardapi.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              {testResults.tradingcardapi.message}
            </div>
          )}
        </div>

        {/* JustTCG */}
        <div className="rounded-xl border border-border bg-background p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-foreground">
                  JustTCG (Condition-Specific MTG &amp; TCGs)
                </h4>
                {settings.justtcg_api_key.configured ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected ({settings.justtcg_api_key.masked})
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-input bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    Optional
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Adds condition-accurate pricing (NM/LP/MP/HP/DMG) &amp; foil variants for MTG during
                daily sync.
              </p>
            </div>

            <a
              href="https://justtcg.com/pricing"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition hover:border-amber-400 hover:bg-amber-400/20 dark:text-amber-300"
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
                  void onSavePatch({ justtcg_api_key: justTcgApiKey.trim() }, "JustTCG API Key", () =>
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
                  testingProvider === "justtcg" ||
                  (!justTcgApiKey.trim() && !settings.justtcg_api_key.configured)
                }
                onClick={() =>
                  void testProviderConnection("justtcg", {
                    apiKey: justTcgApiKey.trim() || undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-input bg-card px-3.5 py-2 text-sm font-medium text-foreground transition hover:border-amber-400/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testingProvider === "justtcg" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlugZap className="h-4 w-4 text-amber-700 dark:text-amber-300" />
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
                      void onSavePatch({ justtcg_api_key: "" }, "JustTCG API Key", () =>
                        setJustTcgApiKey("")
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear
                  </button>
                )}
            </div>
          </div>

          {testResults.justtcg && (
            <div
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                testResults.justtcg.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              {testResults.justtcg.message}
            </div>
          )}
        </div>

        {/* Scryfall Built-in */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-semibold text-foreground">
                Scryfall (MTG Catalog &amp; Pricing)
              </h4>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Built-In • Active
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Used automatically for Magic: The Gathering card lookup and USD market values. No API key
              required.
            </p>
          </div>
        </div>

        <VisionAiKeysCard
          settings={settings}
          geminiApiKey={geminiApiKey}
          openaiApiKey={openaiApiKey}
          savingKey={savingKey}
          onGeminiChange={setGeminiApiKey}
          onOpenaiChange={setOpenaiApiKey}
          onSaveKey={(patch, label, clear) => void onSavePatch(patch, label, clear)}
        />
      </div>
    </section>
  );
}
