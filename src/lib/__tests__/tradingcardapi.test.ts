import { describe, expect, it, vi } from "vitest";
import {
  fetchTradingCardApiChecklist,
  fetchTradingCardApiSets,
  testTradingCardApiConnection,
  TradingCardApiError,
} from "../tradingcardapi";

describe("tradingcardapi", () => {
  it("tests connection and throws TradingCardApiError on unauthorized", async () => {
    const okFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    await expect(testTradingCardApiConnection("tok_123", okFetch)).resolves.toEqual({ ok: true });
    expect(okFetch).toHaveBeenCalledWith(
      "https://api.tradingcardapi.com/v1/catalog/sets?sport=Baseball&page[size]=1",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer tok_123",
          Accept: "application/vnd.api+json",
        }),
      })
    );

    const errFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ errors: [{ detail: "Invalid token" }] }), { status: 401 })
      );
    await expect(testTradingCardApiConnection("bad", errFetch)).rejects.toThrow(
      TradingCardApiError
    );
  });

  it("fetches sports set directory and set checklist from JSON:API responses", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: "set-2024-tc",
                attributes: {
                  name: "2024 Topps Chrome",
                  year: 2024,
                  indexed_cards: 300,
                },
              },
            ],
            links: { next: null },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: "card-1",
                attributes: {
                  name: "Shohei Ohtani",
                  number: "1",
                  title: "Base",
                },
              },
              {
                id: "card-2",
                attributes: {
                  name: "Paul Skenes",
                  number: "150",
                  title: "Rookie Card",
                },
              },
            ],
            links: { next: null },
          }),
          { status: 200 }
        )
      );

    const sets = await fetchTradingCardApiSets("tok_123", "baseball", fetchMock);
    expect(sets).toHaveLength(1);
    expect(sets[0]).toEqual({
      externalId: "set-2024-tc",
      setCode: "set-2024-tc",
      name: "2024 Topps Chrome",
      releaseYear: 2024,
      cardCount: 300,
    });

    const checklist = await fetchTradingCardApiChecklist("tok_123", "set-2024-tc", fetchMock);
    expect(checklist).toHaveLength(2);
    expect(checklist[1]).toEqual({
      externalId: "card-2",
      name: "Paul Skenes",
      cardNumber: "150",
      rarity: "Rookie Card",
      imageUrl: null,
    });
  });
});
