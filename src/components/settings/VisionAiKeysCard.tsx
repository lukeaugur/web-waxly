"use client";

import { useState } from "react";
import { Save, Sparkles } from "lucide-react";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import type { SettingKey } from "@/lib/validation";
import { VISION_PROVIDER_MAP, VISION_PROVIDERS, type VisionProviderId } from "@/lib/visionProviders";
import { SecretKeyInput } from "./SecretKeyInput";

interface VisionAiKeysCardProps {
  settings: PublicSettingsSnapshot;
  savingKey: string | null;
  onSaveKey: (patch: Partial<Record<SettingKey, string>>, label: string, clear?: () => void) => void;
}

/** Configurable Vision AI provider dropdown + API key/model/URL settings card. */
export function VisionAiKeysCard({
  settings,
  savingKey,
  onSaveKey,
}: VisionAiKeysCardProps) {
  const initialProvider =
    settings.vision_ai_provider && settings.vision_ai_provider !== "none"
      ? (settings.vision_ai_provider as VisionProviderId)
      : settings.gemini_api_key.configured
        ? "gemini"
        : settings.openai_api_key.configured
          ? "openai"
          : "none";

  const [provider, setProvider] = useState<VisionProviderId>(initialProvider);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(settings.vision_ai_model ?? "");
  const [baseUrl, setBaseUrl] = useState(settings.vision_ai_base_url ?? "");

  const selectedSpec = provider !== "none" ? VISION_PROVIDER_MAP.get(provider) : undefined;
  const legacyKeyConfigured =
    (provider === "gemini" && settings.gemini_api_key.configured) ||
    (provider === "openai" && settings.openai_api_key.configured);
  const keySaved = settings.vision_ai_api_key.configured || legacyKeyConfigured;
  const maskedKey = settings.vision_ai_api_key.configured
    ? settings.vision_ai_api_key.masked
    : provider === "gemini"
      ? settings.gemini_api_key.masked
      : provider === "openai"
        ? settings.openai_api_key.masked
        : "";

  function handleSave() {
    const patch: Partial<Record<SettingKey, string>> = {
      vision_ai_provider: provider,
      vision_ai_model: model.trim(),
      vision_ai_base_url: baseUrl.trim(),
    };
    if (apiKey.trim()) {
      patch.vision_ai_api_key = apiKey.trim();
    }
    onSaveKey(patch, "Vision AI Settings", () => setApiKey(""));
  }

  return (
    <div className="rounded-xl border border-border bg-background p-5">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-amber-700 dark:text-amber-300" />
        <h4 className="text-sm font-semibold text-foreground">Vision AI Scanner (Optional)</h4>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Webcam scanning works locally with OCR &amp; slab barcodes by default. Select a Vision AI
        service below for higher-accuracy card identification and pre-grade condition hints.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="vision-ai-provider"
            className="block text-xs font-medium text-foreground/90"
          >
            AI Service Provider
          </label>
          <select
            id="vision-ai-provider"
            aria-label="Vision AI Provider"
            value={provider}
            onChange={(e) => {
              const next = e.target.value as VisionProviderId;
              setProvider(next);
              setModel("");
              setBaseUrl("");
            }}
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-amber-400/60 focus:outline-none"
          >
            <option value="none">Disabled (Local OCR &amp; Barcodes only)</option>
            {VISION_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {selectedSpec && selectedSpec.requiresKey && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground/90">
                {selectedSpec.label.split(" (")[0]} API Key
              </label>
              <span className="text-[11px] text-muted-foreground">
                {keySaved ? `Saved (${maskedKey})` : "Not set"}
              </span>
            </div>
            <SecretKeyInput
              label="Vision AI API Key"
              toggleAriaLabel="Toggle Vision AI key visibility"
              value={apiKey}
              onChange={setApiKey}
              placeholder={selectedSpec.keyPlaceholder}
              compact
            />
          </div>
        )}

        {selectedSpec && (
          <>
            <div className="space-y-1.5">
              <label
                htmlFor="vision-ai-model"
                className="block text-xs font-medium text-foreground/90"
              >
                Model Override (Optional)
              </label>
              <input
                id="vision-ai-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={selectedSpec.defaultModel}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-amber-400/60 focus:outline-none"
              />
            </div>

            {!selectedSpec.requiresKey || selectedSpec.id === "openrouter" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="vision-ai-base-url"
                  className="block text-xs font-medium text-foreground/90"
                >
                  Endpoint URL (Optional)
                </label>
                <input
                  id="vision-ai-base-url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder={selectedSpec.defaultBaseUrl}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-amber-400/60 focus:outline-none"
                />
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={savingKey !== null}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-400/25 disabled:opacity-50 dark:text-amber-300"
        >
          <Save className="h-3.5 w-3.5" />
          Save Vision AI Settings
        </button>

        {settings.vision_ai_api_key.configured && settings.vision_ai_api_key.source === "db" && (
          <button
            type="button"
            disabled={savingKey !== null}
            onClick={() =>
              onSaveKey({ vision_ai_api_key: "", vision_ai_provider: "none" }, "Vision AI Key")
            }
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
          >
            Clear Key
          </button>
        )}
      </div>
    </div>
  );
}
