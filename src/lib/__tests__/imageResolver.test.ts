import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { appSettings, catalogCards, catalogSets } from "@/db/schema";
import { TEST_USER_ID } from "@/db/seed";
import {
  isSafeExternalImageUrl,
  resolveCardImageCandidates,
  scoreImageCandidate,
} from "../images/resolver";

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
    // Exact Limited Edition Alpha #232 match from catalog narrows out mismatched Vintage Masters #4
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.source).toBe("catalog");
    expect(result.candidates[0]?.confidenceScore).toBeGreaterThanOrEqual(90);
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
        confidenceScore: 87,
        confidenceTier: "high",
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
    expect(result.tier2Configured).toBe(true);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("scores exact matches higher than mismatched numbers/years and narrows noisy results", () => {
    const target = {
      category: "baseball" as const,
      name: "Ken Griffey Jr.",
      setName: "1989 Upper Deck",
      cardNumber: "1",
      year: 1989,
    };

    const exact = scoreImageCandidate(target, {
      url: "https://i.ebayimg.com/images/g/exact.jpg",
      source: "searxng",
      title: "1989 Upper Deck Ken Griffey Jr. #1 Rookie Card",
      subtitle: "google",
    });
    const wrongYearAndNum = scoreImageCandidate(target, {
      url: "https://www.kronozio.com/wrong.jpg",
      source: "searxng",
      title: "1994 Upper Deck Ken Griffey Jr. #224 Lot",
      subtitle: "bing",
    });

    expect(exact.confidenceScore).toBeGreaterThanOrEqual(80);
    expect(exact.confidenceTier).toBe("high");
    expect(wrongYearAndNum.confidenceScore).toBeLessThan(55);
    expect(wrongYearAndNum.confidenceTier).toBe("low");
  });

  it("ranks clean raw base scans ahead of PSA slab photos and parallel variations", () => {
    const target = {
      category: "basketball" as const,
      name: "Anthony Edwards",
      setName: "2020-21 Panini Prizm",
      cardNumber: "258",
      year: 2020,
      condition: "NM",
    };

    const cleanBaseScan = scoreImageCandidate(target, {
      url: "https://img.comc.com/i/Basketball/2020-21/Panini-Prizm/258/Anthony-Edwards.jpg",
      source: "searxng",
      title: "2020-21 Panini Prizm Anthony Edwards #258",
      subtitle: "comc",
    });
    const sparkleParallel = scoreImageCandidate(target, {
      url: "https://i.ebayimg.com/images/g/sparkle.jpg",
      source: "searxng",
      title: "2020-21 Panini Prizm Anthony Edwards #258 Choice Sparkle",
      subtitle: "ebay",
    });
    const psaSlabVariation = scoreImageCandidate(target, {
      url: "https://i.ebayimg.com/images/g/psa10.jpg",
      source: "searxng",
      title: "2020-21 Panini Prizm Anthony Edwards #258 Variation PSA 10 Gem Mint",
      subtitle: "ebay",
    });

    expect(cleanBaseScan.confidenceScore).toBeGreaterThanOrEqual(90);
    expect(cleanBaseScan.confidenceScore).toBeGreaterThan(sparkleParallel.confidenceScore);
    expect(sparkleParallel.confidenceScore).toBeGreaterThan(psaSlabVariation.confidenceScore);
    expect(psaSlabVariation.confidenceScore).toBeLessThan(70);
  });

  it("breaks equal confidence ties using portrait aspect ratio, resolution, and clean title", async () => {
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

    const fetchFn = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              title: "2024 Panini Prizm #347 Jayden Daniels FREE SHIP HOT INVEST",
              url: "https://ebay.com/1",
              img_src: "https://i.ebayimg.com/images/g/spammy.jpg",
              resolution: "1200 x 800", // landscape crop
              engine: "brave.images",
            },
            {
              title: "2024 Panini Prizm #347 Jayden Daniels",
              url: "https://ebay.com/2",
              img_src: "https://i.ebayimg.com/images/g/clean-hi.jpg",
              resolution: "800 x 1120", // portrait 5:7 high res
              engine: "brave.images",
            },
            {
              title: "2024 Panini Prizm #347 Jayden Daniels",
              url: "https://ebay.com/3",
              img_src: "https://i.ebayimg.com/images/g/clean-lo.jpg",
              resolution: "250 x 350", // portrait lower res
              engine: "brave.images",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as unknown as typeof fetch;

    const result = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "football",
        name: "Jayden Daniels",
        setName: "2024 Panini Prizm",
        cardNumber: "347",
        year: 2024,
        condition: "LP",
      },
      { fetchFn }
    );

    expect(result.candidates.map((c) => c.url)).toEqual([
      "https://i.ebayimg.com/images/g/clean-hi.jpg",
      "https://i.ebayimg.com/images/g/clean-lo.jpg",
      "https://i.ebayimg.com/images/g/spammy.jpg",
    ]);
  });

  it("uses zero-ambiguity direct externalId fetch for Scryfall UUID and TCGdex ID", async () => {
    const created = createDb(":memory:");
    sqlite = created.sqlite;
    const db = created.db;

    const mtgUuid = "12345678-1234-1234-1234-1234567890ab";
    const fetchFn = vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.includes(`api.scryfall.com/cards/${mtgUuid}`)) {
        return new Response(
          JSON.stringify({
            name: "Sheoldred, the Apocalypse",
            set_name: "Dominaria United",
            collector_number: "107",
            image_uris: { normal: "https://cards.scryfall.io/normal/front/s/h/sheoldred.jpg" },
          }),
          { status: 200 }
        );
      }
      if (url.includes("api.tcgdex.net/v2/ja/cards/sv8-100")) {
        return new Response(
          JSON.stringify({
            id: "sv8-100",
            localId: "100",
            name: "Pikachu ex",
            set: { name: "Super Electric Breaker" },
            image: "https://assets.tcgdex.net/ja/sv/sv08/100",
          }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    }) as unknown as typeof fetch;

    const scryfallSearchFn = vi.fn(async () => []);
    const mtgResult = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "mtg",
        name: "Sheoldred, the Apocalypse",
        setName: "Dominaria United",
        cardNumber: "107",
        year: 2022,
        externalId: mtgUuid,
      },
      { fetchFn, scryfallSearchFn }
    );
    expect(mtgResult.candidates).toHaveLength(1);
    expect(mtgResult.candidates[0]).toMatchObject({
      url: "https://cards.scryfall.io/normal/front/s/h/sheoldred.jpg",
      source: "scryfall",
      confidenceScore: 100,
    });
    expect(scryfallSearchFn).not.toHaveBeenCalled();

    const pkResult = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "pokemon",
        name: "Pikachu ex",
        setName: "Super Electric Breaker",
        cardNumber: "100",
        year: 2024,
        externalId: "sv8-100",
        language: "ja",
      },
      { fetchFn }
    );
    expect(pkResult.candidates).toHaveLength(1);
    expect(pkResult.candidates[0]).toMatchObject({
      url: "https://assets.tcgdex.net/ja/sv/sv08/100/high.webp",
      source: "tcgdex",
      confidenceScore: 100,
    });
  });

  it("rewards matching variation, subset, serialNumber, and isRookie metadata", () => {
    const target = {
      category: "basketball" as const,
      name: "Anthony Edwards",
      setName: "2020-21 Panini Prizm",
      cardNumber: "258",
      year: 2020,
      condition: "NM",
      variation: "Variation",
      serialNumber: "/99",
      isRookie: true,
    };

    const exactVariant = scoreImageCandidate(target, {
      url: "https://img.comc.com/i/ae-var.jpg",
      source: "searxng",
      title: "2020-21 Panini Prizm Anthony Edwards #258 Variation RC /99",
      subtitle: "comc",
    });
    const baseOnly = scoreImageCandidate(target, {
      url: "https://img.comc.com/i/ae-base.jpg",
      source: "searxng",
      title: "2020-21 Panini Prizm Anthony Edwards #258",
      subtitle: "comc",
    });

    expect(exactVariant.confidenceScore).toBeGreaterThan(baseOnly.confidenceScore);
    expect(exactVariant.confidenceScore).toBe(100);
  });

  it("queries Lorcast and YGOPRODeck Tier 1 image APIs for lorcana and yugioh cards", async () => {
    const created = createDb(":memory:");
    sqlite = created.sqlite;
    const db = created.db;

    const fetchFn = vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.includes("api.lorcast.com/v0/cards/search")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                name: "Elsa",
                version: "Spirit of Winter",
                collector_number: "207",
                set: { name: "The First Chapter" },
                image_uris: {
                  digital: { normal: "https://cards.lorcast.io/card/digital/normal/elsa-207.avif" },
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("db.ygoprodeck.com/api/v7/cardinfo.php")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                name: "Blue-Eyes White Dragon",
                card_images: [
                  {
                    image_url: "https://images.ygoprodeck.com/images/cards/89631139.jpg",
                    image_url_small: "https://images.ygoprodeck.com/images/cards_small/89631139.jpg",
                  },
                ],
                card_sets: [
                  { set_name: "Legend of Blue Eyes White Dragon", set_code: "LOB-001" },
                ],
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;

    const lorcanaRes = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "lorcana",
        name: "Elsa - Spirit of Winter",
        setName: "The First Chapter",
        cardNumber: "207",
        year: 2023,
      },
      { fetchFn, includeTier2: false }
    );
    expect(lorcanaRes.candidates[0]).toMatchObject({
      source: "lorcast",
      url: "https://cards.lorcast.io/card/digital/normal/elsa-207.avif",
    });

    const ygoRes = await resolveCardImageCandidates(
      db,
      TEST_USER_ID,
      {
        category: "yugioh",
        name: "Blue-Eyes White Dragon",
        setName: "Legend of Blue Eyes White Dragon",
        cardNumber: "LOB-001",
        year: 2002,
      },
      { fetchFn, includeTier2: false }
    );
    expect(ygoRes.candidates[0]).toMatchObject({
      source: "ygoprodeck",
      url: "https://images.ygoprodeck.com/images/cards/89631139.jpg",
    });
  });
});
