import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import { upsertSettings } from "@/lib/settings";
import {
  clearWebSearchCache,
  getSearxngCooldownSeconds,
  searchWebWithSearxng,
} from "../webSearch";

describe("webSearch (SearXNG)", () => {
  beforeEach(() => {
    clearWebSearchCache();
  });

  it("queries SearXNG JSON endpoint and caches results for 15 minutes", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      upsertSettings(db, { searxng_url: "http://localhost:8080/" }, TEST_USER_ID);

      const fetchMock = vi.fn(async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                title: "2000 Fleer Showcase Ken Griffey Jr #30",
                url: "https://www.sportscardspro.com/game/baseball/2000-fleer-showcase/ken-griffey-jr-30",
                content: "Ungraded $3.50 | PSA 9 $55.00",
                engine: "google",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

      const first = await searchWebWithSearxng(db, TEST_USER_ID, "Ken Griffey Jr 30", {
        fetchFn: fetchMock as unknown as typeof fetch,
      });
      expect(first).toHaveLength(1);
      expect(first[0]?.title).toContain("2000 Fleer Showcase");
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const second = await searchWebWithSearxng(db, TEST_USER_ID, "Ken Griffey Jr 30", {
        fetchFn: fetchMock as unknown as typeof fetch,
      });
      expect(second).toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      sqlite.close();
    }
  });

  it("returns empty array when searxng_url is not configured", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const fetchMock = vi.fn();
      const results = await searchWebWithSearxng(db, TEST_USER_ID, "Pikachu", {
        fetchFn: fetchMock as unknown as typeof fetch,
      });
      expect(results).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      sqlite.close();
    }
  });

  it("triggers exponential cooldown circuit breaker on HTTP 429 and skips follow-up requests", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      upsertSettings(db, { searxng_url: "http://localhost:8080" }, TEST_USER_ID);

      const fetchMock = vi.fn(async () => new Response("Too Many Requests", { status: 429 }));
      const onRateLimit = vi.fn();

      const first = await searchWebWithSearxng(db, TEST_USER_ID, "Charizard", {
        fetchFn: fetchMock as unknown as typeof fetch,
        onRateLimit,
      });
      expect(first).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(onRateLimit).toHaveBeenCalledWith(30);
      expect(getSearxngCooldownSeconds("http://localhost:8080")).toBeGreaterThan(0);

      // Subsequent query during cooldown should not hit fetch
      const second = await searchWebWithSearxng(db, TEST_USER_ID, "Blastoise", {
        fetchFn: fetchMock as unknown as typeof fetch,
        onRateLimit,
      });
      expect(second).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(onRateLimit).toHaveBeenCalledTimes(2);
    } finally {
      sqlite.close();
    }
  });

  it("triggers cooldown on empty response with rate-limited unresponsive engines without caching empty results", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      upsertSettings(db, { searxng_url: "http://localhost:8080" }, TEST_USER_ID);

      const fetchMock = vi.fn(async () =>
        new Response(
          JSON.stringify({
            results: [],
            unresponsive_engines: [["google", "CAPTCHA"]],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
      const onRateLimit = vi.fn();

      const results = await searchWebWithSearxng(db, TEST_USER_ID, "Black Lotus", {
        fetchFn: fetchMock as unknown as typeof fetch,
        onRateLimit,
      });
      expect(results).toEqual([]);
      expect(onRateLimit).toHaveBeenCalledWith(30);
      expect(getSearxngCooldownSeconds("http://localhost:8080")).toBeGreaterThan(0);
    } finally {
      sqlite.close();
    }
  });

  it("returns empty array cleanly when SearXNG responds with malformed HTML/JSON", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      upsertSettings(db, { searxng_url: "http://localhost:8080" }, TEST_USER_ID);
      const fetchMock = vi.fn(
        async () => new Response("<html>Bad Gateway</html>", { status: 200 })
      );
      const results = await searchWebWithSearxng(db, TEST_USER_ID, "Mox Pearl", {
        fetchFn: fetchMock as unknown as typeof fetch,
      });
      expect(results).toEqual([]);
    } finally {
      sqlite.close();
    }
  });
});
