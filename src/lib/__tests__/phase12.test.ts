import { describe, expect, it, vi } from "vitest";
import { findMatchingCard } from "../duplicates";
import { mapPokemonCardToMatch, searchPokemonCards } from "../pokemonCatalog";

describe("Phase 12: Pokémon catalog & duplicate detection", () => {
  it("maps Pokémon TCG API response to PokemonSearchMatch", () => {
    const match = mapPokemonCardToMatch({
      id: "base1-4",
      name: "Charizard",
      number: "4",
      set: {
        name: "Base",
        releaseDate: "1999/01/09",
      },
      images: {
        small: "https://images.pokemontcg.io/base1/4.png",
        large: "https://images.pokemontcg.io/base1/4_hires.png",
      },
      tcgplayer: {
        prices: {
          holofoil: { market: 399.99 },
        },
      },
    });

    expect(match).toEqual({
      pokemonId: "base1-4",
      name: "Charizard",
      setName: "Base",
      cardNumber: "4",
      year: 1999,
      imageUrl: "https://images.pokemontcg.io/base1/4_hires.png",
      usdCents: null,
      usdFoilCents: 39999,
    });
  });

  it("queries Pokémon TCG API and returns mapped matches", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [
            {
              id: "sv3pt5-199",
              name: "Charizard ex",
              number: "199",
              set: { name: "151", releaseDate: "2023/09/22" },
              tcgplayer: { prices: { holofoil: { market: 120.5 } } },
            },
          ],
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const results = await searchPokemonCards("Charizard", fetchFn);
    expect(results).toHaveLength(1);
    expect(results[0].name).toBe("Charizard ex");
    expect(results[0].usdFoilCents).toBe(12050);
  });

  it("detects duplicate cards by category, name, set, number, condition, and binder", () => {
    const existing = [
      {
        id: "c1",
        collectionId: "b1",
        category: "pokemon",
        name: "Charizard",
        setName: "Base",
        cardNumber: "4",
        condition: "LP",
        quantity: 1,
      },
    ];

    expect(
      findMatchingCard(
        {
          collectionId: "b1",
          category: "pokemon",
          name: " charizard ",
          setName: "base",
          cardNumber: "4",
          condition: "LP",
        },
        existing
      )?.id
    ).toBe("c1");

    // Different condition -> not a duplicate
    expect(
      findMatchingCard(
        {
          collectionId: "b1",
          category: "pokemon",
          name: "Charizard",
          setName: "Base",
          cardNumber: "4",
          condition: "NM",
        },
        existing
      )
    ).toBeNull();
  });
});
