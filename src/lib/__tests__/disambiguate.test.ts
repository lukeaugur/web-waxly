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
    } finally {
      sqlite.close();
    }
  });
});
