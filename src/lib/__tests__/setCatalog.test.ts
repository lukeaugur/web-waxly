import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import {
  importCatalogSetFromPricerUrl,
  installCatalogSet,
  learnCardIntoCatalog,
  resolvePricerBaseUrl,
  searchCatalogCards,
  searchCatalogSets,
  syncSetDirectory,
  uninstallCatalogSet,
  upsertCustomCatalogSet,
} from "../setCatalog";

describe("setCatalog", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
    vi.restoreAllMocks();
  });

  it("syncs MTG set directory, installs set printings, searches cards, and uninstalls", async () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);

    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                code: "fdn",
                name: "Foundations",
                released_at: "2024-11-15",
                card_count: 270,
                set_type: "core",
              },
              {
                code: "tfdn",
                name: "Foundations Tokens",
                released_at: "2024-11-15",
                card_count: 10,
                set_type: "token",
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            has_more: false,
            data: [
              {
                id: "scry-1",
                name: "Llanowar Elves",
                collector_number: "227",
                released_at: "2024-11-15",
                rarity: "common",
                finishes: ["nonfoil", "foil"],
                image_uris: { normal: "https://example.com/elves.jpg" },
                prices: { usd: "0.25" },
              },
              {
                id: "scry-2",
                name: "Sol Ring",
                collector_number: "410",
                released_at: "2024-11-15",
                rarity: "uncommon",
                finishes: ["nonfoil"],
                prices: { usd: "1.95" },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const dirResult = await syncSetDirectory(db, "mtg", mockFetch);
    expect(dirResult.syncedCount).toBe(1);

    const sets = searchCatalogSets(db, { category: "mtg", query: "Foundations" });
    expect(sets).toHaveLength(1);
    expect(sets[0].installed).toBe(false);

    const installed = await installCatalogSet(db, sets[0].id, mockFetch);
    expect(installed.cardCount).toBe(2);
    expect(installed.set.installed).toBe(true);

    const cards = searchCatalogCards(db, { setId: sets[0].id, query: "227" });
    expect(cards).toHaveLength(1);
    expect(cards[0].name).toBe("Llanowar Elves");
    expect(cards[0].marketValueCents).toBe(25);
    expect(cards[0].setName).toBe("Foundations");

    uninstallCatalogSet(db, sets[0].id);
    const afterUninstall = searchCatalogSets(db, { category: "mtg", installedOnly: true });
    expect(afterUninstall).toHaveLength(0);
    expect(searchCatalogCards(db, { setId: sets[0].id })).toHaveLength(0);
  });

  it("creates custom sports sets with checklists and deletes them on uninstall", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);

    const { set, cardCount } = upsertCustomCatalogSet(db, {
      category: "baseball",
      name: "Topps Chrome",
      releaseYear: 2024,
      cards: [
        { name: "Shohei Ohtani", cardNumber: "1", marketValueCents: 1500 },
        { name: "Paul Skenes", cardNumber: "150", marketValueCents: 4500 },
      ],
    });

    expect(cardCount).toBe(2);
    expect(set.isCustom).toBe(true);
    expect(set.installed).toBe(true);

    const found = searchCatalogCards(db, { category: "baseball", query: "Skenes" });
    expect(found).toHaveLength(1);
    expect(found[0].cardNumber).toBe("150");

    uninstallCatalogSet(db, set.id);
    expect(searchCatalogSets(db, { category: "baseball" })).toHaveLength(0);
  });

  it("learns newly added sports cards into catalog_sets and catalog_cards without duplicates", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);

    const first = learnCardIntoCatalog(db, {
      category: "basketball",
      setName: "Panini Prizm",
      year: 2023,
      name: "Victor Wembanyama",
      cardNumber: "136",
      marketValueCents: 6500,
    });
    expect(first.learned).toBe(true);

    const dup = learnCardIntoCatalog(db, {
      category: "basketball",
      setName: "panini prizm",
      year: 2023,
      name: "victor wembanyama",
      cardNumber: "136",
      marketValueCents: 6500,
    });
    expect(dup.learned).toBe(false);

    const sets = searchCatalogSets(db, { category: "basketball" });
    expect(sets).toHaveLength(1);
    expect(sets[0].cardCount).toBe(1);
    expect(sets[0].installed).toBe(true);
  });

  it("imports a checklist URL via waxly-pricer, remembers sourceUrl, and supports Re-sync", async () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);

    expect(resolvePricerBaseUrl("http://waxly-pricer:4000/v1/market/sales")).toBe(
      "http://waxly-pricer:4000"
    );

    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            setName: "2023 Panini Select Basketball",
            cards: [
              { number: "1", name: "Victor Wembanyama", rarity: "Concourse", estimatedCents: 3500 },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            setName: "2023 Panini Select Basketball",
            cards: [
              { number: "1", name: "Victor Wembanyama", rarity: "Concourse", estimatedCents: 3800 },
              { number: "2", name: "Brandon Miller", rarity: "Concourse", estimatedCents: 1200 },
            ],
          }),
          { status: 200 }
        )
      );

    const imported = await importCatalogSetFromPricerUrl(db, {
      category: "basketball",
      url: "https://example.com/2023-panini-select",
      pricerBaseUrl: "http://waxly-pricer:4000",
      fetchFn: mockFetch,
    });
    expect(imported.cardCount).toBe(1);
    expect(imported.set.sourceUrl).toBe("https://example.com/2023-panini-select");

    const resynced = await installCatalogSet(db, imported.set.id, mockFetch, {
      pricerBaseUrl: "http://waxly-pricer:4000",
    });
    expect(resynced.cardCount).toBe(2);
    expect(searchCatalogCards(db, { setId: imported.set.id })).toHaveLength(2);
  });
});
