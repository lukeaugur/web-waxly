"use client";

import { Sparkles } from "lucide-react";
import type { PublicSettingsSnapshot } from "@/lib/settings";
import { SecretKeyInput } from "./SecretKeyInput";

interface VisionAiKeysCardProps {
  settings: PublicSettingsSnapshot;
  geminiApiKey: string;
  openaiApiKey: string;
  savingKey: string | null;
  onGeminiChange: (value: string) => void;
  onOpenaiChange: (value: string) => void;
  onSaveKey: (patch: Record<string, string>, label: string, clear?: () => void) => void;
}

/** Optional Gemini / OpenAI Vision API key configuration card. */
export function VisionAiKeysCard({
  settings,
  geminiApiKey,
  openaiApiKey,
  savingKey,
  onGeminiChange,
  onOpenaiChange,
  onSaveKey,
}: VisionAiKeysCardProps) {
  return (
    <div className="rounded-xl border border-border bg-background p-5">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-amber-700 dark:text-amber-300" />
        <h4 className="text-sm font-semibold text-foreground">
          AI Vision Scanner Keys (Optional)
        </h4>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Webcam scanning works locally with OCR &amp; slab barcodes by default. Add a Gemini or OpenAI key for higher-accuracy AI card identification.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-foreground/90">Google Gemini API Key</label>
            <span className="text-[11px] text-muted-foreground">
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
              onChange={onGeminiChange}
              placeholder="AIza..."
              compact
            />
            <button
              type="button"
              disabled={!geminiApiKey.trim() || savingKey !== null}
              onClick={() =>
                onSaveKey({ gemini_api_key: geminiApiKey.trim() }, "Gemini API Key", () =>
                  onGeminiChange("")
                )
              }
              className="rounded-xl border border-input bg-card px-3 py-2 text-xs font-semibold text-foreground hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300 disabled:opacity-50"
            >
              Save
            </button>
            {settings.gemini_api_key.configured && settings.gemini_api_key.source === "db" && (
              <button
                type="button"
                aria-label="Clear Gemini API key"
                onClick={() => onSaveKey({ gemini_api_key: "" }, "Gemini API Key")}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-foreground/90">OpenAI API Key</label>
            <span className="text-[11px] text-muted-foreground">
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
              onChange={onOpenaiChange}
              placeholder="sk-..."
              compact
            />
            <button
              type="button"
              disabled={!openaiApiKey.trim() || savingKey !== null}
              onClick={() =>
                onSaveKey({ openai_api_key: openaiApiKey.trim() }, "OpenAI API Key", () =>
                  onOpenaiChange("")
                )
              }
              className="rounded-xl border border-input bg-card px-3 py-2 text-xs font-semibold text-foreground hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300 disabled:opacity-50"
            >
              Save
            </button>
            {settings.openai_api_key.configured && settings.openai_api_key.source === "db" && (
              <button
                type="button"
                aria-label="Clear OpenAI API key"
                onClick={() => onSaveKey({ openai_api_key: "" }, "OpenAI API Key")}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
