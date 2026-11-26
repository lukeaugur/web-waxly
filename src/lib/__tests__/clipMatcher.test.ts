import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { catalogCardEmbeddings, catalogCards, catalogSets } from "@/db/schema";
import {
  cosineSimilarity,
  matchImageAgainstCatalog,
  preindexInstalledCatalogEmbeddings,
  rankVisualMatches,
} from "../clipMatcher";

describe("clipMatcher", () => {
  it("computes cosine similarity and ranks visual candidates in descending order", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([], [])).toBe(0);

    const ranked = rankVisualMatches(
      [1, 0, 0],
      [
        {
          id: "c1",
          name: "Lightning Bolt",
          setName: "Alpha",
          cardNumber: "161",
          year: 1993,
          category: "mtg",
          imageUrl: "https://example.com/bolt.jpg",
          marketValueCents: 1000,
          embedding: [0.2, 0.9, 0],
        },
        {
          id: "c2",
          name: "Black Lotus",
          setName: "Alpha",
          cardNumber: "232",
          year: 1993,
          category: "mtg",
          imageUrl: "https://example.com/lotus.jpg",
          marketValueCents: 500000,
          embedding: [0.99, 0.1, 0],
        },
      ],
      2
    );

    expect(ranked.map((r) => r.name)).toEqual(["Black Lotus", "Lightning Bolt"]);
    expect(ranked[0].similarity).toBeGreaterThan(ranked[1].similarity);
  });

  it("pre-indexes and matches catalog_cards using catalog_card_embeddings", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      const now = Date.now();
      db.insert(catalogSets)
        .values({
          id: "set-1",
          category: "mtg",
          setCode: "fdn",
          name: "Foundations",
          releaseYear: 2024,
          cardCount: 2,
          installed: true,
          isCustom: false,
          updatedAt: now,
        })
        .run();

      db.insert(catalogCards)
        .values([
          {
            id: "cc-1",
            setId: "set-1",
            category: "mtg",
            name: "Llanowar Elves",
            cardNumber: "10",
            year: 2024,
            imageUrl: "https://img.example/elves.jpg",
            marketValueCents: 150,
          },
          {
            id: "cc-2",
            setId: "set-1",
            category: "mtg",
            name: "Day of Judgment",
            cardNumber: "11",
            year: 2024,
            imageUrl: "https://img.example/doj.jpg",
            marketValueCents: 450,
          },
        ])
        .run();

      let embedCalls = 0;
      const fakeEmbedder = async (input: string) => {
        embedCalls++;
        if (input.includes("elves.jpg")) return [0.95, 0.05];
        if (input.includes("doj.jpg")) return [0.1, 0.9];
        return [0.98, 0.02]; // scanned query image
      };

      // Pre-index first card only
      const pre = await preindexInstalledCatalogEmbeddings(db, {
        setId: "set-1",
        limit: 1,
        embedder: fakeEmbedder,
      });
      expect(pre).toEqual({ indexed: 1, skipped: 0, remaining: 1 });
      expect(db.select().from(catalogCardEmbeddings).all()).toHaveLength(1);

      // First scan embeds the remaining catalog card + query
      const first = await matchImageAgainstCatalog(db, "data:image/jpeg;base64,AAAA", {
        category: "mtg",
        embedder: fakeEmbedder,
      });

      expect(first.matches[0]?.name).toBe("Llanowar Elves");
      expect(first.indexedCount).toBe(2);
      const storedRows = db.select().from(catalogCardEmbeddings).all();
      expect(storedRows).toHaveLength(2);
      expect(storedRows[0]?.embeddingBlob).toBeInstanceOf(Buffer);
      expect(storedRows[0]?.embeddingJson).toBe("");
      const callsAfterFirst = embedCalls;

      // Second scan reuses persisted catalog_card_embeddings (only 1 embed call for query)
      const second = await matchImageAgainstCatalog(db, "data:image/jpeg;base64,AAAA", {
        category: "mtg",
        embedder: fakeEmbedder,
      });
      expect(second.matches[0]?.name).toBe("Llanowar Elves");
      expect(embedCalls).toBe(callsAfterFirst + 1);
    } finally {
      sqlite.close();
    }
  });
});
