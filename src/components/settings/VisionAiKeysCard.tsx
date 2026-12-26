"use client";

import { useState } from "react";
import { Save, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import type { SettingKey } from "@/lib/cardConstants";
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
    settings.vision_ai_provider !== undefined
      ? ((settings.vision_ai_provider || "none") as VisionProviderId)
      : settings.gemini_api_key.configured
        ? "gemini"
        : settings.openai_api_key.configured
          ? "openai"
          : "none";

  const [provider, setProvider] = useState<VisionProviderId>(initialProvider);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(settings.vision_ai_model ?? "");
  const [baseUrl, setBaseUrl] = useState(settings.vision_ai_base_url ?? "");
  const [draftsByProvider, setDraftsByProvider] = useState<
    Partial<Record<VisionProviderId, { model: string; baseUrl: string }>>
  >(() => ({
    [initialProvider]: {
      model: settings.vision_ai_model ?? "",
      baseUrl: settings.vision_ai_base_url ?? "",
    },
  }));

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
    <Card>
      <CardHeader className="border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-input bg-background text-foreground/90">
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <div>
            <CardTitle>Vision AI Scanner (Optional)</CardTitle>
            <CardDescription>
              Webcam scanning works locally with OCR &amp; slab barcodes by default. Select a Vision AI
              service below for higher-accuracy card identification and pre-grade condition hints.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="vision-ai-provider"
            className="block text-xs font-medium text-foreground/90"
          >
            AI Service Provider
          </label>
          <Select
            id="vision-ai-provider"
            aria-label="Vision AI Provider"
            value={provider}
            onChange={(e) => {
              const next = e.target.value as VisionProviderId;
              setDraftsByProvider((prev) => ({
                ...prev,
                [provider]: { model, baseUrl },
              }));
              const savedForNext = draftsByProvider[next];
              setProvider(next);
              setModel(savedForNext?.model ?? "");
              setBaseUrl(savedForNext?.baseUrl ?? "");
            }}
          >
            <option value="none">Disabled (Local OCR &amp; Barcodes only)</option>
            {VISION_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </div>

        {selectedSpec && selectedSpec.requiresKey && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground/90">
                {selectedSpec.label.split(" (")[0]} API Key
              </label>
              <span className="text-xs text-muted-foreground">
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
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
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
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="lg"
          disabled={savingKey !== null}
          onClick={handleSave}
        >
          <Save className="h-3.5 w-3.5" />
          Save Vision AI Settings
        </Button>

        {settings.vision_ai_api_key.configured && settings.vision_ai_api_key.source === "db" && (
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={savingKey !== null}
            onClick={() => {
              setProvider("none");
              void onSaveKey({ vision_ai_api_key: "", vision_ai_provider: "none" }, "Vision AI Key");
            }}
          >
            Clear Key
          </Button>
        )}
      </div>
      </CardContent>
    </Card>
  );
}
