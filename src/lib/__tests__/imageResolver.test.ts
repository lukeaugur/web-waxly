import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { appSettings, catalogCards, catalogSets } from "@/db/schema";
import { TEST_USER_ID } from "@/db/seed";
import { isSafeExternalImageUrl, resolveCardImageCandidates } from "../images/resolver";

describe("isSafeExternalImageUrl", () => {
  it("accepts public https URLs and rejects unsafe or local URLs", () => {
    expect(isSafeExternalImageUrl("https://cards.scryfall.io/normal/front/1/2/123.jpg")).toBe(true);
    expect(isSafeExternalImageUrl("http://cards.scryfall.io/normal/front/1/2/123.jpg")).toBe(false);
    expect(isSafeExternalImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalImageUrl("https://localhost/card.jpg")).toBe(false);
    expect(isSafeExternalImageUrl("https://127.0.0.1/card.jpg")).toBe(false);
    expect(isSafeExternalImageUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeExternalImageUrl("https://10.0.0.5/card.jpg")).toBe(false);
    expect(isSafeExternalImageUrl("https://user:pass@example.com/card.jpg")).toBe(false);
  });
});

describe("resolveCardImageCandidates", () => {
  let sqlite: { close: () => void } | null = null;

  afterEach(() => {
    sqlite?.close();
    sqlite = null;
  });

  it("resolves Tier 1 candidates from local catalog and Scryfall without calling Tier 2 when unconfigured", async () => {
    const created = createDb(":memory:");
    sqlite = created.sqlite;
    const db = created.db;

    db.insert(catalogSets)
      .values({
        id: "mtg:lea",
        category: "mtg",
        setCode: "lea",
        name: "Limited Edition Alpha",
        releaseYear: 1993,
        cardCount: 1,
        installed: true,
        isCustom: false,
        lastSyncedAt: Date.now(),
        updatedAt: Date.now(),
      })
      .run();

    db.insert(catalogCards)
      .values({
        id: "mtg:lea:1",
        setId: "mtg:lea",
        category: "mtg",
        name: "Black Lotus",
        cardNumber: "232",
        year: 1993,
        rarity: "rare",
        finishOptions: "[]",
        imageUrl: "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg",
        marketValueCents: 0,
        externalId: "lea-232",
      })
      .run();

    const scryfallSearchFn = vi.fn(async () => [
      {
        scryfallId: "sf-1",
        name: "Black Lotus",
        setName: "Limited Edition Alpha",
        cardNumber: "232",
        year: 1993,
        imageUrl: "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg", // duplicate of catalog
        usdCents: null,
        usdFoilCents: null,
      },
      {
        scryfallId: "sf-2",
        name: "Black Lotus",
        setName: "Vintage Masters",
        cardNumber: "4",
        year: 2014,
        imageUrl: "https://cards.scryfall.io/normal/front/4/a/4a2e428c.jpg",
        usdCents: null,
        usdFoilCents: null,
      },
    ]);

    const result = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "mtg",
        name: "Black Lotus",
        setName: "Limited Edition Alpha",
        cardNumber: "232",
        year: 1993,
      },
      { scryfallSearchFn }
    );

    expect(result.tier2Configured).toBe(false);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]?.source).toBe("catalog");
    expect(result.candidates[1]?.source).toBe("scryfall");
  });

  it("queries Tier 2 SearXNG images when configured and Tier 1 has fewer than 3 candidates", async () => {
    const created = createDb(":memory:");
    sqlite = created.sqlite;
    const db = created.db;

    db.insert(appSettings)
      .values({
        userId: TEST_USER_ID,
        key: "searxng_url",
        value: "http://localhost:8080",
        updatedAt: Date.now(),
      })
      .run();

    const fetchFn = vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.includes("localhost:8080/search")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                title: "1986 Fleer Michael Jordan #57",
                url: "https://example.com/jordan-57",
                img_src: "https://images.example.com/jordan-57.jpg",
                engine: "google",
              },
              {
                title: "Unsafe local",
                url: "https://example.com/bad",
                img_src: "http://127.0.0.1/bad.jpg",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const result = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "basketball",
        name: "Michael Jordan",
        setName: "Fleer",
        cardNumber: "57",
        year: 1986,
      },
      { fetchFn }
    );

    expect(result.tier2Configured).toBe(true);
    expect(result.candidates).toEqual([
      {
        url: "https://images.example.com/jordan-57.jpg",
        source: "searxng",
        sourceLabel: "SearXNG",
        title: "1986 Fleer Michael Jordan #57",
        subtitle: "google",
      },
    ]);
  });

  it("never calls Tier 2 SearXNG when includeTier2 is false, even if Tier 1 returns 0 results", async () => {
    const created = createDb(":memory:");
    sqlite = created.sqlite;
    const db = created.db;

    db.insert(appSettings)
      .values({
        userId: TEST_USER_ID,
        key: "searxng_url",
        value: "http://localhost:8080",
        updatedAt: Date.now(),
      })
      .run();

    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 }));
    const scryfallSearchFn = vi.fn(async () => []);

    const result = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "mtg",
        name: "Unknown Card",
        setName: "Test",
        cardNumber: "1",
        year: 2024,
      },
      {
        includeTier2: false,
        fetchFn: fetchFn as unknown as typeof fetch,
        scryfallSearchFn,
      }
    );

    expect(result.candidates).toEqual([]);
    expect(result.tier2Configured).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
