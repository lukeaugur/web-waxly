import { describe, expect, it, vi } from "vitest";
import { JustTcgError, lookupJustTcgPrice } from "../justtcg";

describe("justtcg helper", () => {
  it("picks the matching condition and finish variant in integer cents", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [
            {
              id: "card-1",
              name: "Sheoldred, the Apocalypse",
              set_name: "Dominaria United",
              variants: [
                { condition: "Near Mint", printing: "Normal", price: 75.5 },
                { condition: "Lightly Played", printing: "Normal", price: 68.25 },
                { condition: "Lightly Played", printing: "Foil", price: 82.0 },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as unknown as typeof fetch;

    const result = await lookupJustTcgPrice({
      apiKey: "jtcg_test",
      name: "Sheoldred, the Apocalypse",
      setName: "Dominaria United",
      condition: "LP",
      finish: "foil",
      fetchFn: mockFetch,
    });

    expect(result).not.toBeNull();
    expect(result?.priceCents).toBe(8200);
    expect(result?.condition).toBe("Lightly Played");
    expect(result?.printing).toBe("Foil");
  });

  it("throws JustTcgError on 401 unauthorized", async () => {
    const mockFetch = vi.fn(
      async () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 })
    ) as unknown as typeof fetch;

    await expect(
      lookupJustTcgPrice({
        apiKey: "bad",
        name: "Lightning Bolt",
        fetchFn: mockFetch,
      })
    ).rejects.toBeInstanceOf(JustTcgError);
  });
});
