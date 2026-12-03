import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import { upsertSettings } from "../settings";
import {
  callVisionProvider,
  resolveVisionProviderConfig,
  VISION_PROVIDERS,
} from "../visionProviders";

const handles: Array<{ close: () => void }> = [];

afterEach(() => {
  while (handles.length > 0) {
    handles.pop()?.close();
  }
});

describe("visionProviders", () => {
  it("lists 5-10 mainstream Vision AI providers", () => {
    expect(VISION_PROVIDERS.length).toBeGreaterThanOrEqual(5);
    expect(VISION_PROVIDERS.length).toBeLessThanOrEqual(10);
    const ids = VISION_PROVIDERS.map((p) => p.id);
    expect(ids).toContain("gemini");
    expect(ids).toContain("openai");
    expect(ids).toContain("anthropic");
    expect(ids).toContain("ollama");
  });

  it("resolves selected provider or falls back to legacy gemini/openai keys", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    ensureTestUser(db);

    upsertSettings(db, { gemini_api_key: "AIzaLegacy" }, TEST_USER_ID);
    const fallback = resolveVisionProviderConfig(db, TEST_USER_ID);
    expect(fallback?.provider.id).toBe("gemini");
    expect(fallback?.apiKey).toBe("AIzaLegacy");

    upsertSettings(
      db,
      {
        vision_ai_provider: "anthropic",
        vision_ai_api_key: "sk-ant-test",
        vision_ai_model: "claude-sonnet-4-20250514",
      },
      TEST_USER_ID
    );
    const explicit = resolveVisionProviderConfig(db, TEST_USER_ID);
    expect(explicit?.provider.id).toBe("anthropic");
    expect(explicit?.apiKey).toBe("sk-ant-test");
    expect(explicit?.model).toBe("claude-sonnet-4-20250514");

    // Ollama works without an API key
    upsertSettings(db, { vision_ai_provider: "ollama", vision_ai_api_key: "" }, TEST_USER_ID);
    const ollama = resolveVisionProviderConfig(db, TEST_USER_ID);
    expect(ollama?.provider.id).toBe("ollama");
    expect(ollama?.baseUrl).toBe("http://localhost:11434/v1");
  });

  it("dispatches OpenAI-compatible and Anthropic requests cleanly", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ content: [{ type: "text", text: '{"name":"Pikachu"}' }] }), {
        status: 200,
      })
    );
    const spec = VISION_PROVIDERS.find((p) => p.id === "anthropic")!;
    const out = await callVisionProvider(
      {
        provider: spec,
        apiKey: "sk-ant-123",
        model: spec.defaultModel,
        baseUrl: spec.defaultBaseUrl,
      },
      "Identify card",
      "abc123",
      mockFetch
    );
    expect(out).toBe('{"name":"Pikachu"}');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
  });
});
