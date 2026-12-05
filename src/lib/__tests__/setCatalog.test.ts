import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  cacheCatalogSet,
  ensureCatalogSetCached,
  ensureSetDirectoryFresh,
  searchCatalogSets,
  syncSetDirectory,
} from "../setCatalog";

function createTestDb() {
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: "drizzle" });
  return { db, sqlite };
}

describe("setCatalog universal providers & on-demand caching", () => {
  it("excludes Scryfall digital sets while keeping physical promos & memorabilia with parentSetCode", async () => {
    const { db, sqlite } = createTestDb();
    try {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [
              {
                code: "fdn",
                name: "Foundations",
                released_at: "2024-11-15",
                card_count: 270,
                set_type: "core",
                block: "Foundations",
                digital: false,
              },
              {
                code: "pfdn",
                name: "Foundations Promos",
                released_at: "2024-11-15",
                card_count: 15,
                set_type: "promo",
                parent_set_code: "fdn",
                digital: false,
              },
              {
                code: "afdn",
                name: "Foundations Art Series",
                released_at: "2024-11-15",
                card_count: 54,
                set_type: "memorabilia",
                parent_set_code: "fdn",
                digital: false,
              },
              {
                code: "y24",
                name: "Alchemy: Foundations",
                released_at: "2024-12-01",
                card_count: 30,
                set_type: "alchemy",
                digital: true,
              },
            ],
          }),
          { status: 200 }
        )
      );

      const res = await syncSetDirectory(db, "mtg", fetchMock);
      expect(res.syncedCount).toBe(3);

      const sets = searchCatalogSets(db, { category: "mtg" });
      expect(sets.map((s) => s.setCode).sort()).toEqual(["afdn", "fdn", "pfdn"]);

      const promo = sets.find((s) => s.setCode === "pfdn");
      expect(promo?.setType).toBe("promo");
      expect(promo?.parentSetCode).toBe("fdn");
      expect(promo?.brand).toBe("Wizards of the Coast");
    } finally {
      sqlite.close();
    }
  });

  it("syncs Yu-Gi-Oh! (YGOPRODeck) and Disney Lorcana (Lorcast) directories and caches checklists on demand", async () => {
    const { db, sqlite } = createTestDb();
    try {
      const ygoFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify([
              {
                set_name: "Legend of Blue Eyes White Dragon",
                set_code: "LOB",
                num_of_cards: 126,
                tcg_date: "2002-03-08",
              },
              {
                set_name: "Duel Links Mini Box",
                set_code: "DL1",
                num_of_cards: 20,
                tcg_date: "2020-01-01",
              },
            ]),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 89631139,
                  name: "Blue-Eyes White Dragon",
                  card_sets: [
                    {
                      set_name: "Legend of Blue Eyes White Dragon",
                      set_code: "LOB-001",
                      set_rarity: "Ultra Rare",
                      set_price: "42.50",
                    },
                  ],
                  card_images: [{ image_url_small: "https://example.com/bewd.jpg" }],
                },
              ],
            }),
            { status: 200 }
          )
        );

      const ygoDir = await syncSetDirectory(db, "yugioh", ygoFetch);
      expect(ygoDir.syncedCount).toBe(1);

      const firstCache = await ensureCatalogSetCached(db, "yugioh:lob", ygoFetch);
      expect(firstCache.fromCache).toBe(false);
      expect(firstCache.cardCount).toBe(1);

      // Second call uses SQLite cache without calling fetch again
      const secondCache = await ensureCatalogSetCached(db, "yugioh:lob", ygoFetch);
      expect(secondCache.fromCache).toBe(true);
      expect(ygoFetch).toHaveBeenCalledTimes(2);

      const lorcanaFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              results: [{ id: "set-1", code: "1", name: "The First Chapter", released_at: "2023-08-18" }],
            }),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify([
              {
                id: "lor-1",
                name: "Elsa",
                version: "Spirit of Winter",
                collector_number: "42",
                rarity: "Enchanted",
                prices: { usd: "850.00" },
              },
            ]),
            { status: 200 }
          )
        );

      const lorDir = await syncSetDirectory(db, "lorcana", lorcanaFetch);
      expect(lorDir.syncedCount).toBe(1);
      const lorCards = await cacheCatalogSet(db, "lorcana:1", lorcanaFetch);
      expect(lorCards.cardCount).toBe(1);
    } finally {
      sqlite.close();
    }
  });

  it("auto-syncs empty directories once and skips when fresh", async () => {
    const { db, sqlite } = createTestDb();
    try {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            results: [{ id: "set-2", code: "2", name: "Rise of the Floodborn", released_at: "2023-11-17" }],
          }),
          { status: 200 }
        )
      );

      const first = await ensureSetDirectoryFresh(db, "lorcana", fetchMock);
      expect(first.synced).toBe(true);
      expect(first.syncedCount).toBe(1);

      const second = await ensureSetDirectoryFresh(db, "lorcana", fetchMock);
      expect(second.synced).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      sqlite.close();
    }
  });
});
