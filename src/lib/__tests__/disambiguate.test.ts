import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import { upsertSettings } from "@/lib/settings";
import { clearWebSearchCache } from "@/lib/webSearch";
import { disambiguateCardFromWeb } from "@/lib/pricing/disambiguate";

describe("pricing/disambiguate", () => {
  beforeEach(() => {
    clearWebSearchCache();
  });

  it("extracts year, setName, cardNumber, and raw median cents from SearXNG snippets", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      upsertSettings(db, { searxng_url: "http://localhost:8080" }, TEST_USER_ID);

      const fetchFn = vi.fn(async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                title: "2000 Fleer Showcase Ken Griffey Jr #30 | SportsCardsPro",
                url: "https://www.sportscardspro.com/game/baseball/2000-fleer-showcase/ken-griffey-jr-30",
                content: "Ungraded: $4.00 | PSA 9: $55.00 | PSA 10: $88.00",
                engine: "google",
              },
              {
                title: "2000 Fleer Showcase Ken Griffey Jr #30 Reds",
                url: "https://www.ebay.com/itm/123",
                content: "Sold for $6.00",
                engine: "duckduckgo",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      ) as unknown as typeof fetch;

      const res = await disambiguateCardFromWeb(
        db,
        TEST_USER_ID,
        {
          category: "baseball",
          name: "Ken Griffey Jr",
          cardNumber: "30",
          visualHints: "Reds Fleer black and white",
        },
        { fetchFn }
      );

      expect(res.configured).toBe(true);
      expect(res.match).toEqual({
        year: 2000,
        setName: "Fleer Showcase",
        cardNumber: "30",
        estimatedCents: 500,
        sourceTitle: "2000 Fleer Showcase Ken Griffey Jr #30 | SportsCardsPro",
        sourceUrl:
          "https://www.sportscardspro.com/game/baseball/2000-fleer-showcase/ken-griffey-jr-30",
      });
      expect(res.candidates.length).toBeGreaterThanOrEqual(1);
      expect(res.candidates[0]).toMatchObject({
        name: "Ken Griffey Jr",
        setName: "Fleer Showcase",
        cardNumber: "30",
        year: 2000,
      });
    } finally {
      sqlite.close();
    }
  });

  it("retries unquoted when the quoted query returns no results", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      upsertSettings(db, { searxng_url: "http://localhost:8080" }, TEST_USER_ID);

      const fetchFn = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ results: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              results: [
                {
                  title: "2023 Topps Chrome Shohei Ohtani #17 | SportsCardsPro",
                  url: "https://www.sportscardspro.com/game/baseball/2023-topps-chrome/shohei-ohtani-17",
                  content: "Ungraded $8.00",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        ) as unknown as typeof fetch;

      const res = await disambiguateCardFromWeb(
        db,
        TEST_USER_ID,
        { category: "baseball", name: "Shohei Ohtani" },
        { fetchFn, paced: false }
      );

      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(res.candidates).toHaveLength(1);
      expect(res.candidates[0]?.setName).toBe("Topps Chrome");
      expect(res.candidates[0]?.cardNumber).toBe("17");
    } finally {
      sqlite.close();
    }
  });

  it("returns rateLimited=true without retrying unquoted on HTTP 429", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      upsertSettings(db, { searxng_url: "http://localhost:8080" }, TEST_USER_ID);

      const fetchFn = vi.fn(
        async () => new Response("Too Many Requests", { status: 429 })
      ) as unknown as typeof fetch;

      const res = await disambiguateCardFromWeb(
        db,
        TEST_USER_ID,
        { category: "pokemon", name: "Pikachu" },
        { fetchFn, paced: false }
      );

      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(res.configured).toBe(true);
      expect(res.rateLimited).toBe(true);
      expect(res.retryAfterSeconds).toBe(30);
      expect(res.candidates).toEqual([]);
    } finally {
      sqlite.close();
    }
  });
});
