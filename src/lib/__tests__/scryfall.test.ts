import { describe, expect, it } from "vitest";
import { mapScryfallCardToMatch } from "../scryfall";

describe("mapScryfallCardToMatch", () => {
  it("maps Scryfall card fields and prices to integer cents", () => {
    const match = mapScryfallCardToMatch({
      id: "scry-123",
      name: "Lightning Bolt",
      set_name: "Limited Edition Alpha",
      collector_number: "161",
      released_at: "1993-08-05",
      image_uris: {
        small: "https://cards.scryfall.io/small/bolt.jpg",
      },
      prices: {
        usd: "250.50",
        usd_foil: null,
      },
    });

    expect(match).toEqual({
      scryfallId: "scry-123",
      name: "Lightning Bolt",
      setName: "Limited Edition Alpha",
      cardNumber: "161",
      year: 1993,
      imageUrl: "https://cards.scryfall.io/small/bolt.jpg",
      usdCents: 25050,
      usdFoilCents: null,
    });
  });

  it("handles double-faced cards and missing prices", () => {
    const match = mapScryfallCardToMatch({
      id: "scry-456",
      name: "Delver of Secrets // Insectile Aberration",
      set_name: "Innistrad",
      collector_number: "51",
      card_faces: [
        {
          image_uris: {
            small: "https://cards.scryfall.io/small/delver.jpg",
          },
        },
      ],
      prices: {},
    });

    expect(match.year).toBeNull();
    expect(match.imageUrl).toBe("https://cards.scryfall.io/small/delver.jpg");
    expect(match.usdCents).toBeNull();
  });
});
