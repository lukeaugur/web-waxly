"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, PlugZap, Save, Trash2 } from "lucide-react";
import type { PublicSettingsSnapshot, SecretSettingStatus } from "@/lib/settings";
import type { SettingKey } from "@/lib/validation";
import { SecretKeyInput } from "./SecretKeyInput";

interface TestResult {
  ok: boolean;
  message: string;
}

type OptionalPricingProvider =
  | "justtcg"
  | "thecardapi"
  | "compsniper"
  | "gemrate"
  | "tradingcardapi";

interface ProviderMeta {
  id: OptionalPricingProvider;
  label: string;
  settingKey: SettingKey;
  description: string;
  placeholder: string;
  testable?: "justtcg" | "thecardapi" | "tradingcardapi";
}

const OPTIONAL_PROVIDERS: ProviderMeta[] = [
  {
    id: "justtcg",
    label: "JustTCG (TCG Condition-Split Pricing)",
    settingKey: "justtcg_api_key",
    description:
      "Optional free-tier API (1,000 req/mo) for condition-split NM/LP/MP/HP pricing on MTG & Pokémon.",
    placeholder: "Paste JustTCG API key...",
    testable: "justtcg",
  },
  {
    id: "thecardapi",
    label: "The Card API (Sports & TCG Comps)",
    settingKey: "thecardapi_api_key",
    description:
      "Optional free-tier API (5,000 daily sales rows) for eBay & TCGplayer sold comps.",
    placeholder: "Paste TheCardAPI key...",
    testable: "thecardapi",
  },
  {
    id: "compsniper",
    label: "CompSniper (eBay Best Offers & Slabs)",
    settingKey: "compsniper_api_key",
    description:
      "Optional free-tier API (100 req/mo) for 3-year eBay sold history & accepted Best Offers.",
    placeholder: "Paste CompSniper API key...",
  },
  {
    id: "gemrate",
    label: "GemRate (Cross-Grader Cert & Pop)",
    settingKey: "gemrate_api_key",
    description:
      "Optional partner API key for PSA/BGS/SGC/CGC cert verification & population context.",
    placeholder: "Paste GemRate API key...",
  },
  {
    id: "tradingcardapi",
    label: "Trading Card API (Sports Set Directory)",
    settingKey: "tradingcardapi_api_key",
    description:
      "Optional API key for syncing sports card set directories & checklists.",
    placeholder: "Paste Trading Card API key...",
    testable: "tradingcardapi",
  },
];

interface ApiKeysSectionProps {
  settings: PublicSettingsSnapshot;
  savingKey: string | null;
  onSavePatch: (
    updates: Partial<Record<SettingKey, string>>,
    label: string,
    clearInput?: () => void
  ) => Promise<void>;
}

/** Pricing data sources overview and compact optional API key selector. */
export function ApiKeysSection({ settings, savingKey, onSavePatch }: ApiKeysSectionProps) {
  const [selectedProvider, setSelectedProvider] = useState<OptionalPricingProvider>("justtcg");
  const [keyInput, setKeyInput] = useState("");
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult | null>>({});

  const activeMeta =
    OPTIONAL_PROVIDERS.find((p) => p.id === selectedProvider) ?? OPTIONAL_PROVIDERS[0];

  function getSecretStatus(key: SettingKey): SecretSettingStatus {
    const val = settings[key as keyof PublicSettingsSnapshot];
    if (val && typeof val === "object" && "configured" in val) {
      return val;
    }
    return { configured: false, masked: "", source: "none" };
  }

  const activeStatus = getSecretStatus(activeMeta.settingKey);

  async function testProviderConnection(
    provider: "thecardapi" | "tradingcardapi" | "justtcg",
    apiKey?: string
  ) {
    setTestingProvider(provider);
    setTestResults((prev) => ({ ...prev, [provider]: null }));
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey }),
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

  const testResult = testResults[activeMeta.id];

  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-xl">
      <div className="mb-5 flex items-center gap-2.5 border-b border-border pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-300">
          <KeyRound className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Data Sources &amp; Optional Pricing Keys
          </h3>
          <p className="text-xs text-muted-foreground">
            Built-in zero-key sources run automatically. Add optional free-tier keys below to boost
            condition or slab coverage.
          </p>
        </div>
      </div>

      {/* Zero-Key Built-In Sources Banner */}
      <div className="mb-5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-semibold text-foreground">
              Built-In Free Sources Active
            </span>
          </div>
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            No API keys required
          </span>
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Scryfall &amp; TCGCSV (MTG) • TCGdex &amp; TCGCSV (Pokémon) • 130point, COMC &amp; PSA APR
          (Sports &amp; Slabs) • Local Sales &amp; Cross-Grade Fallbacks
        </p>
      </div>

      {/* Configured Optional Key Pills */}
      <div className="mb-4 flex flex-wrap gap-2">
        {OPTIONAL_PROVIDERS.map((p) => {
          const st = getSecretStatus(p.settingKey);
          const isSelected = p.id === selectedProvider;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedProvider(p.id);
                setKeyInput("");
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                isSelected
                  ? "border-amber-400/60 bg-amber-400/15 text-amber-700 dark:text-amber-300"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  st.configured ? "bg-emerald-500" : "bg-zinc-500"
                }`}
              />
              {p.id === "justtcg"
                ? "JustTCG"
                : p.id === "thecardapi"
                  ? "The Card API"
                  : p.id === "compsniper"
                    ? "CompSniper"
                    : p.id === "gemrate"
                      ? "GemRate"
                      : "Trading Card API"}
            </button>
          );
        })}
      </div>

      {/* Single Focused Provider Editor */}
      <div className="rounded-xl border border-border bg-background p-4">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-foreground">{activeMeta.label}</h4>
            <p className="mt-0.5 text-xs text-muted-foreground">{activeMeta.description}</p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              activeStatus.configured
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border bg-muted text-muted-foreground"
            }`}
          >
            {activeStatus.configured ? `Configured (${activeStatus.masked})` : "Not Configured"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SecretKeyInput
            label={`${activeMeta.label} Key`}
            value={keyInput}
            onChange={setKeyInput}
            placeholder={activeMeta.placeholder}
          />
          <button
            type="button"
            disabled={savingKey !== null || !keyInput.trim()}
            onClick={() =>
              void onSavePatch(
                { [activeMeta.settingKey]: keyInput },
                activeMeta.label,
                () => setKeyInput("")
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 transition hover:bg-amber-400/25 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
          {activeStatus.configured && (
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() => void onSavePatch({ [activeMeta.settingKey]: "" }, activeMeta.label)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
          {activeMeta.testable && (
            <button
              type="button"
              disabled={testingProvider !== null}
              onClick={() =>
                void testProviderConnection(
                  activeMeta.testable!,
                  keyInput.trim() || undefined
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-input bg-card px-3 py-2 text-xs font-medium text-foreground transition hover:border-amber-400/50 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-50"
            >
              {testingProvider === activeMeta.testable ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlugZap className="h-3.5 w-3.5" />
              )}
              Test Connection
            </button>
          )}
        </div>

        {testResult && (
          <p
            className={`mt-2 text-xs font-medium ${
              testResult.ok
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-rose-700 dark:text-rose-300"
            }`}
          >
            {testResult.message}
          </p>
        )}
      </div>
    </section>
  );
}
