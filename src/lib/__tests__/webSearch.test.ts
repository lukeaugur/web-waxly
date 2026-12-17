import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import { upsertSettings } from "@/lib/settings";
import { clearWebSearchCache, searchWebWithSearxng } from "../webSearch";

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
});
