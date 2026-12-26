import type { WaxlyDb } from "@/db";
import { getEffectiveSetting } from "./settings";

export type VisionProviderProtocol = "gemini" | "openai" | "anthropic";

export type VisionProviderId =
  | "none"
  | "gemini"
  | "openai"
  | "anthropic"
  | "xai"
  | "openrouter"
  | "groq"
  | "mistral"
  | "ollama";

export interface VisionProviderSpec {
  id: Exclude<VisionProviderId, "none">;
  label: string;
  protocol: VisionProviderProtocol;
  defaultModel: string;
  defaultBaseUrl: string;
  requiresKey: boolean;
  keyPlaceholder: string;
  envVar?: string;
}

/**
 * Hardcoded registry of Vision AI providers supported by the card scanner.
 * Add or remove entries here as AI services evolve.
 */
export const VISION_PROVIDERS: readonly VisionProviderSpec[] = [
  {
    id: "gemini",
    label: "Google Gemini (gemini-2.5-flash)",
    protocol: "gemini",
    defaultModel: "gemini-2.5-flash",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    requiresKey: true,
    keyPlaceholder: "AIza...",
    envVar: "GEMINI_API_KEY",
  },
  {
    id: "openai",
    label: "OpenAI (gpt-4o-mini)",
    protocol: "openai",
    defaultModel: "gpt-4o-mini",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresKey: true,
    keyPlaceholder: "sk-...",
    envVar: "OPENAI_API_KEY",
  },
  {
    id: "anthropic",
    label: "Anthropic Claude (claude-sonnet-4)",
    protocol: "anthropic",
    defaultModel: "claude-sonnet-4-20250514",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    requiresKey: true,
    keyPlaceholder: "sk-ant-...",
    envVar: "ANTHROPIC_API_KEY",
  },
  {
    id: "xai",
    label: "xAI Grok (grok-2-vision)",
    protocol: "openai",
    defaultModel: "grok-2-vision-1212",
    defaultBaseUrl: "https://api.x.ai/v1",
    requiresKey: true,
    keyPlaceholder: "xai-...",
    envVar: "XAI_API_KEY",
  },
  {
    id: "openrouter",
    label: "OpenRouter (multi-model)",
    protocol: "openai",
    defaultModel: "google/gemini-2.5-flash",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    requiresKey: true,
    keyPlaceholder: "sk-or-...",
    envVar: "OPENROUTER_API_KEY",
  },
  {
    id: "groq",
    label: "Groq (Llama 4 Scout Vision)",
    protocol: "openai",
    defaultModel: "meta-llama/llama-4-scout-17b-16e-instruct",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    requiresKey: true,
    keyPlaceholder: "gsk_...",
    envVar: "GROQ_API_KEY",
  },
  {
    id: "mistral",
    label: "Mistral (Pixtral 12B)",
    protocol: "openai",
    defaultModel: "pixtral-12b-2409",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    requiresKey: true,
    keyPlaceholder: "...",
    envVar: "MISTRAL_API_KEY",
  },
  {
    id: "ollama",
    label: "Ollama (Local Vision)",
    protocol: "openai",
    defaultModel: "llama3.2-vision",
    defaultBaseUrl: "http://localhost:11434/v1",
    requiresKey: false,
    keyPlaceholder: "(optional)",
  },
] as const;

export const VISION_PROVIDER_MAP = new Map<string, VisionProviderSpec>(
  VISION_PROVIDERS.map((p) => [p.id, p])
);

export interface ResolvedVisionConfig {
  provider: VisionProviderSpec;
  apiKey: string;
  model: string;
  baseUrl: string;
}

const VISION_TIMEOUT_MS = 15_000;

/** Resolves the active Vision AI provider from settings with legacy Gemini/OpenAI fallbacks. */
export function resolveVisionProviderConfig(
  db: WaxlyDb,
  userId: string = ""
): ResolvedVisionConfig | null {
  const selectedSetting = getEffectiveSetting(db, "vision_ai_provider", userId);
  const selectedId = selectedSetting.value;
  const configuredKey = getEffectiveSetting(db, "vision_ai_api_key", userId).value;
  const customModel = getEffectiveSetting(db, "vision_ai_model", userId).value;
  const customBaseUrl = getEffectiveSetting(db, "vision_ai_base_url", userId).value;

  // Respect an explicit user choice of "none" even if env/legacy keys exist.
  if (selectedSetting.source === "db" && selectedId === "none") {
    return null;
  }

  if (selectedId && selectedId !== "none") {
    const spec = VISION_PROVIDER_MAP.get(selectedId);
    if (!spec) return null;

    const envKey = spec.envVar ? (process.env[spec.envVar]?.trim() ?? "") : "";
    const legacyKey =
      spec.id === "gemini"
        ? getEffectiveSetting(db, "gemini_api_key", userId).value
        : spec.id === "openai"
          ? getEffectiveSetting(db, "openai_api_key", userId).value
          : "";
    const apiKey = configuredKey || legacyKey || envKey;

    if (spec.requiresKey && !apiKey) return null;

    return {
      provider: spec,
      apiKey,
      model: customModel || spec.defaultModel,
      baseUrl: (customBaseUrl || spec.defaultBaseUrl).replace(/\/+$/, ""),
    };
  }

  // Backward-compatible fallback when vision_ai_provider has not been explicitly chosen
  const geminiKey =
    getEffectiveSetting(db, "gemini_api_key", userId).value ||
    process.env.GEMINI_API_KEY?.trim() ||
    "";
  if (geminiKey) {
    const spec = VISION_PROVIDER_MAP.get("gemini")!;
    return {
      provider: spec,
      apiKey: geminiKey,
      model: customModel || spec.defaultModel,
      baseUrl: spec.defaultBaseUrl,
    };
  }

  const openaiKey =
    getEffectiveSetting(db, "openai_api_key", userId).value ||
    process.env.OPENAI_API_KEY?.trim() ||
    "";
  if (openaiKey) {
    const spec = VISION_PROVIDER_MAP.get("openai")!;
    return {
      provider: spec,
      apiKey: openaiKey,
      model: customModel || spec.defaultModel,
      baseUrl: spec.defaultBaseUrl,
    };
  }

  return null;
}

/** Sends an image + JSON extraction prompt to the configured Vision AI provider. */
export async function callVisionProvider(
  config: ResolvedVisionConfig,
  prompt: string,
  cleanBase64: string,
  fetchFn: typeof fetch = fetch
): Promise<string> {
  const { provider, apiKey, model, baseUrl } = config;

  if (provider.protocol === "gemini") {
    const res = await fetchFn(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: "image/jpeg", data: cleanBase64 } },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );
    if (!res.ok) throw new Error(`${provider.label} error (${res.status})`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  }

  if (provider.protocol === "anthropic") {
    const res = await fetchFn(`${baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: "image/jpeg", data: cleanBase64 },
              },
              { type: "text", text: prompt },
            ],
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`${provider.label} error (${res.status})`);
    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    return data.content?.find((c) => c.type === "text")?.text ?? "{}";
  }

  // OpenAI-compatible protocol (OpenAI, xAI Grok, OpenRouter, Groq, Mistral, Ollama)
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  const res = await fetchFn(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${cleanBase64}` } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`${provider.label} error (${res.status})`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "{}";
}
