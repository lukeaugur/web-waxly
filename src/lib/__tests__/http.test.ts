import { describe, expect, it, vi } from "vitest";
import { DEFAULT_UPSTREAM_TIMEOUT_MS, fetchWithTimeout, readJsonSafe } from "../http";

describe("fetchWithTimeout", () => {
  it("attaches an AbortSignal and forwards options to fetchFn", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );

    const res = await fetchWithTimeout("https://example.com/api", {
      headers: { Accept: "application/json" },
      timeoutMs: 2500,
      fetchFn: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = mockFetch.mock.calls[0];
    expect(calledUrl).toBe("https://example.com/api");
    expect(init?.headers).toEqual({ Accept: "application/json" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("combines caller AbortSignal with the timeout signal", async () => {
    const controller = new AbortController();
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("ok", { status: 200 }));

    await fetchWithTimeout("https://example.com/api", {
      signal: controller.signal,
      fetchFn: mockFetch,
    });

    const [, init] = mockFetch.mock.calls[0];
    expect(init?.signal?.aborted).toBe(false);
    controller.abort();
    expect(init?.signal?.aborted).toBe(true);
    expect(DEFAULT_UPSTREAM_TIMEOUT_MS).toBe(8_000);
  });

  it("falls back to default timeout for zero, negative, or NaN timeoutMs", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("ok", { status: 200 }));
    for (const invalidTimeout of [0, -100, Number.NaN]) {
      await fetchWithTimeout("https://example.com/api", {
        timeoutMs: invalidTimeout,
        fetchFn: mockFetch,
      });
    }
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it("readJsonSafe returns null for invalid or non-object JSON responses", async () => {
    expect(await readJsonSafe(new Response("<html>error</html>", { status: 200 }))).toBeNull();
    expect(await readJsonSafe(new Response('"just a string"', { status: 200 }))).toBeNull();
    expect(await readJsonSafe(new Response("null", { status: 200 }))).toBeNull();
    expect(await readJsonSafe(new Response('{"ok":true}', { status: 200 }))).toEqual({ ok: true });
  });
});
