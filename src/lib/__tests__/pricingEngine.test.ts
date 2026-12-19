import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { cards, priceSnapshots, sales, user } from "@/db/schema";
import { resolveCardValuation } from "../pricing/engine";
import {
  applyConditionMultiplier,
  computeAskSpreadPercent,
  estimateCrossGradePrice,
  normalizeCompObservations,
  normalizeListedObservations,
} from "../pricing/normalize";
import { compactHistoricalSnapshots, recordCardValuation } from "../pricing/rollup";
import { extractCompPricesFromHtml, lookupLocalSalesCents } from "../pricing/sportsSources";
import {
  lookupTcgCsvBreakdown,
  lookupTcgdexMarketCents,
  lookupYgoProDeckMarketCents,
  parseMtgjsonEntryCents,
  stripCardNameSuffixes,
} from "../pricing/tcgSources";

const USER_ID = "user-pricing-test";

function seedUserAndCard(
  db: ReturnType<typeof createDb>["db"],
  overrides: Partial<typeof cards.$inferInsert> = {}
) {
  const now = Date.now();
  db.insert(user)
    .values({
      id: USER_ID,
      name: "Test User",
      email: "pricing@example.com",
      emailVerified: true,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    })
    .onConflictDoNothing()
    .run();

  const id = overrides.id ?? "card-1";
  db.insert(cards)
    .values({
      id,
      userId: USER_ID,
      category: "pokemon",
      name: "Charizard",
      setName: "Base Set",
      cardNumber: "4",
      condition: "NM",
      status: "vaulted",
      quantity: 1,
      costBasisCents: 5000,
      marketValueCents: 0,
      attributes: "{}",
      notes: "",
      createdAt: now,
      updatedAt: now,
      ...overrides,
    })
    .run();
  return id;
}

describe("pricingEngine (Phase 73)", () => {
  const handles: Array<ReturnType<typeof createDb>["sqlite"]> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it("normalizes 1 -> 5+ comp observations with confidence & spike clamping", () => {
    // 1 obs with prior baseline $10.00 (1000c) clamps $500 spike to $30.00 (3000c)
    const singleClamped = normalizeCompObservations([50000], { priorBaselineCents: 1000 });
    expect(singleClamped).toMatchObject({
      marketValueCents: 3000,
      sampleCount: 1,
      confidence: "low",
    });

    // 3 obs -> Medium confidence, outlier damped
    const medium = normalizeCompObservations([2000, 2200, 95000]);
    expect(medium).toMatchObject({
      marketValueCents: 2100,
      sampleCount: 3,
      confidence: "medium",
    });

    // 6 obs -> High confidence, trimmed median
    const high = normalizeCompObservations([100, 2000, 2100, 2200, 2300, 50000]);
    expect(high).toMatchObject({
      marketValueCents: 2150,
      sampleCount: 6,
      confidence: "high",
    });
  });

  it("estimates cross-grade slab values from raw baseline", () => {
    expect(estimateCrossGradePrice(1000, "10")).toMatchObject({
      marketValueCents: 3200,
      confidence: "low",
      source: "inferred",
    });
    expect(estimateCrossGradePrice(1000, "9")).toMatchObject({
      marketValueCents: 1450,
      confidence: "low",
    });
  });

  it("resolves Pokémon cards via TCGdex + TCGCSV and caches in catalog_price_cache", async () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    const cardId = seedUserAndCard(db);
    const card = db.select().from(cards).where(eq(cards.id, cardId)).get()!;

    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("api.tcgdex.net/v2/en/cards?name=")) {
        return new Response(JSON.stringify([{ id: "base1-4", name: "Charizard" }]), { status: 200 });
      }
      if (url.includes("api.tcgdex.net/v2/en/cards/base1-4")) {
        return new Response(
          JSON.stringify({ pricing: { tcgplayer: { normal: { marketPrice: 200.0 } } } }),
          { status: 200 }
        );
      }
      if (url.includes("tcgcsv.com/tcgplayer/3/groups")) {
        return new Response(JSON.stringify({ results: [{ groupId: 604, name: "Base Set" }] }), {
          status: 200,
        });
      }
      if (url.includes("tcgcsv.com/tcgplayer/3/604/products")) {
        return new Response(JSON.stringify({ results: [{ productId: 42, name: "Charizard" }] }), {
          status: 200,
        });
      }
      if (url.includes("tcgcsv.com/tcgplayer/3/604/prices")) {
        return new Response(
          JSON.stringify({ results: [{ productId: 42, marketPrice: 220.0, subTypeName: "Normal" }] }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    });

    const first = await resolveCardValuation(db, card, { fetchFn: mockFetch });
    expect(first).toMatchObject({
      marketValueCents: 21000, // average of $200 and $220
      confidence: "high",
      sourceDetail: "tcgdex+tcgcsv",
    });

    // Second call hits SQLite catalog_price_cache without calling fetch again
    const callsBefore = mockFetch.mock.calls.length;
    const second = await resolveCardValuation(db, card, { fetchFn: mockFetch });
    expect(second?.marketValueCents).toBe(21000);
    expect(mockFetch.mock.calls.length).toBe(callsBefore);
  });

  it("uses local sales feedback loop and base-card anchor for sports cards", async () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    const cardId = seedUserAndCard(db, {
      id: "sport-1",
      category: "basketball",
      name: "Victor Wembanyama",
      setName: "Prizm",
      cardNumber: "136",
    });

    const now = Date.now();
    db.insert(sales)
      .values([
      {
        id: "sale-1",
        userId: USER_ID,
        cardName: "Victor Wembanyama",
        setName: "Prizm",
        category: "basketball",
        quantity: 2,
        salePriceCents: 4500,
        soldAt: now - 1000,
      },
      {
        id: "sale-2",
        userId: USER_ID,
        cardName: "Victor Wembanyama",
        setName: "Prizm",
        category: "basketball",
        quantity: 1,
        salePriceCents: 4700,
        soldAt: now,
      },
      ])
      .run();

    const card = db.select().from(cards).where(eq(cards.id, cardId)).get()!;
    const val = await resolveCardValuation(db, card, {
      fetchFn: vi.fn(async () => new Response("", { status: 404 })),
    });
    expect(val).toMatchObject({
      marketValueCents: 4600,
      sampleCount: 2,
      confidence: "medium",
      source: "sale",
    });
  });

  it("records change-only snapshots and compacts daily -> weekly -> monthly history", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    const cardId = seedUserAndCard(db);
    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;

    // First valuation writes snapshot + updates materialized card fields
    const r1 = recordCardValuation(
      db,
      cardId,
      {
        marketValueCents: 1500,
        sampleCount: 5,
        confidence: "high",
        source: "api",
        sourceDetail: "scryfall",
      },
      { nowMs: now }
    );
    expect(r1.snapshotRecorded).toBe(true);

    // Identical valuation 1 day later skips duplicate snapshot row
    const r2 = recordCardValuation(
      db,
      cardId,
      {
        marketValueCents: 1500,
        sampleCount: 5,
        confidence: "high",
        source: "api",
        sourceDetail: "scryfall",
      },
      { nowMs: now + DAY }
    );
    expect(r2.snapshotRecorded).toBe(false);

    const updatedCard = db.select().from(cards).where(eq(cards.id, cardId)).get()!;
    expect(updatedCard.priceConfidence).toBe("high");
    expect(updatedCard.priceSampleCount).toBe(5);
    expect(updatedCard.athCents).toBe(1500);

    // Seed 2 daily snapshots >100 days old in the same week and 2 weekly snapshots >2.5 years old in same month
    db.insert(priceSnapshots)
      .values([
        {
          id: "old-d1",
          cardId,
          marketValueCents: 1100,
          granularity: "daily",
          source: "api",
          recordedAt: now - 120 * DAY,
        },
        {
          id: "old-d2",
          cardId,
          marketValueCents: 1200,
          granularity: "daily",
          source: "api",
          recordedAt: now - 120 * DAY + 3600 * 1000,
        },
        {
          id: "old-w1",
          cardId,
          marketValueCents: 800,
          granularity: "weekly",
          source: "api",
          recordedAt: now - 900 * DAY,
        },
        {
          id: "old-w2",
          cardId,
          marketValueCents: 900,
          granularity: "weekly",
          source: "api",
          recordedAt: now - 900 * DAY + 3600 * 1000,
        },
      ])
      .run();

    const compacted = compactHistoricalSnapshots(db, now);
    expect(compacted.compactedToWeekly).toBe(1);
    expect(compacted.compactedToMonthly).toBe(1);
    expect(updatedCard.prev30dCents).toBeGreaterThanOrEqual(0);
  });

  it("parses MTGJSON retail prices across TCGplayer and Card Kingdom", () => {
    const cents = parseMtgjsonEntryCents(
      {
        paper: {
          tcgplayer: { retail: { normal: { "2026-12-01": 10.0 } } },
          cardkingdom: { retail: { normal: { "2026-12-01": 12.0 } } },
        },
      },
      "nonfoil"
    );
    expect(cents).toBe(1100);
  });

  it("separates listed prices from sold market value and gates 1-comp probes over stable baselines", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    const cardId = seedUserAndCard(db, {
      id: "card-gated",
      marketValueCents: 5000,
      listedPriceCents: 0,
      priceConfidence: "high",
      priceSampleCount: 5,
    });

    // Normalizes active listings without 0.85x haircut and computes spread
    const listedMedian = normalizeListedObservations([6000, 7000, 7500, 8000, 9000, 50000]);
    expect(listedMedian).toBe(7750);
    expect(computeAskSpreadPercent(5000, listedMedian)).toBe(55);

    // 1-comp low-confidence probe should NOT overwrite an existing $50.00 sold baseline,
    // but SHOULD record the active listedPriceCents
    recordCardValuation(db, cardId, {
      marketValueCents: 14000,
      listedPriceCents: listedMedian,
      sampleCount: 1,
      confidence: "low",
      source: "api",
      sourceDetail: "130point",
    });

    const afterProbe = db.select().from(cards).where(eq(cards.id, cardId)).get()!;
    expect(afterProbe.marketValueCents).toBe(5000);
    expect(afterProbe.listedPriceCents).toBe(7750);
    expect(afterProbe.lastPriceSyncStatus).toBe("preserved");

    // Listed-only valuation (marketValueCents: 0) updates listedPriceCents without zeroing sold value
    recordCardValuation(db, cardId, {
      marketValueCents: 0,
      listedPriceCents: 8200,
      sampleCount: 2,
      confidence: "low",
      source: "api",
      sourceDetail: "comc-listed",
    });
    const afterListedOnly = db.select().from(cards).where(eq(cards.id, cardId)).get()!;
    expect(afterListedOnly.marketValueCents).toBe(5000);
    expect(afterListedOnly.listedPriceCents).toBe(8200);
    expect(afterListedOnly.lastPriceSyncStatus).toBe("no_data");
  });

  it("extracts structured comp prices while filtering shipping/noise and supports TCG condition math", () => {
    const html = `
      <header>Free shipping on orders over $99.00</header>
      <script>var promo = "$1.99";</script>
      <table>
        <tr><td>Shipping charge $4.99</td></tr>
        <tr><td>Victor Wembanyama Prizm Lot of 10 cards</td><td>$120.00</td></tr>
        <tr><td>2023 Prizm Victor Wembanyama #136</td><td>$45.00</td></tr>
        <tr><td>2023 Prizm Victor Wembanyama #136</td><td>$50.00 (plus $5.00 shipping)</td></tr>
      </table>
      <footer>Promo code SAVE $10.00</footer>
    `;
    expect(extractCompPricesFromHtml(html)).toEqual([4500, 5000]);

    expect(extractCompPricesFromHtml(JSON.stringify([{ salePrice: "42.50" }, { price: 47 }]))).toEqual([
      4250,
      4700,
    ]);

    expect(applyConditionMultiplier(10000, "NM")).toBe(10000);
    expect(applyConditionMultiplier(10000, "LP")).toBe(8500);
    expect(applyConditionMultiplier(10000, "MP")).toBe(7000);
    expect(applyConditionMultiplier(10000, "HP")).toBe(5000);
    expect(applyConditionMultiplier(10000, "DMG")).toBe(3000);
    expect(applyConditionMultiplier(10000, "GRADED")).toBe(10000);
  });

  it("does not double-divide unit salePriceCents by quantity in lookupLocalSalesCents", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    seedUserAndCard(db, { id: "c-multi", category: "mtg", name: "Sol Ring", setName: "Commander" });

    db.insert(sales)
      .values({
        id: "sale-multi",
        userId: USER_ID,
        category: "mtg",
        cardName: "Sol Ring",
        setName: "Commander",
        quantity: 4,
        salePriceCents: 2500, // Unit price $25.00
        soldAt: Date.now(),
      })
      .run();

    expect(
      lookupLocalSalesCents(db, {
        userId: USER_ID,
        category: "mtg",
        cardName: "Sol Ring",
        setName: "Commander",
      })
    ).toEqual([2500]);
  });

  it("matches exact TCGdex & TCGCSV prints and caches per-set TCGCSV data", async () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);

    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("api.tcgdex.net/v2/en/cards?name=")) {
        return new Response(
          JSON.stringify([
            { id: "sv1-199", localId: "199", name: "Pikachu" },
            { id: "base1-58", localId: "58", name: "Pikachu" },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("api.tcgdex.net/v2/en/cards/base1-58")) {
        return new Response(
          JSON.stringify({ pricing: { tcgplayer: { normal: { marketPrice: 3.5 } } } }),
          { status: 200 }
        );
      }
      if (url.includes("tcgcsv.com/tcgplayer/3/groups")) {
        return new Response(
          JSON.stringify({ results: [{ groupId: 604, name: "Base Set" }] }),
          { status: 200 }
        );
      }
      if (url.includes("tcgcsv.com/tcgplayer/3/604/products")) {
        return new Response(
          JSON.stringify({
            results: [
              { productId: 1, name: "Pikachu Booster Box" },
              { productId: 2, name: "Pikachu & Zekrom GX" },
              {
                productId: 3,
                name: "Pikachu",
                extendedData: [{ name: "Number", value: "58/102" }],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("tcgcsv.com/tcgplayer/3/604/prices")) {
        return new Response(
          JSON.stringify({
            results: [
              { productId: 1, marketPrice: 500.0, subTypeName: "Normal" },
              { productId: 2, marketPrice: 25.0, subTypeName: "Normal" },
              { productId: 3, marketPrice: 3.25, midPrice: 4.0, subTypeName: "Normal" },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    });

    const dexCents = await lookupTcgdexMarketCents("Pikachu", {
      setName: "Base Set (base1)",
      cardNumber: "58",
      fetchFn: mockFetch,
    });
    expect(dexCents).toBe(350);

    const firstCsv = await lookupTcgCsvBreakdown(
      db,
      { category: "pokemon", name: "Pikachu", setName: "Base Set", cardNumber: "58" },
      mockFetch
    );
    expect(firstCsv).toEqual({ marketCents: 325, listedCents: 400 });

    const callsAfterFirst = mockFetch.mock.calls.length;
    const secondCsv = await lookupTcgCsvBreakdown(
      db,
      { category: "pokemon", name: "Pikachu", setName: "Base Set", cardNumber: "58" },
      mockFetch
    );
    expect(secondCsv).toEqual({ marketCents: 325, listedCents: 400 });
    expect(mockFetch.mock.calls.length).toBe(callsAfterFirst);
  });

  it("separates catalog_price_cache keys by parallel/year so sports variants do not collide", async () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    const baseId = seedUserAndCard(db, {
      id: "sport-base",
      category: "football",
      name: "C.J. Stroud",
      setName: "Prizm",
      cardNumber: "339",
      year: 2023,
      attributes: JSON.stringify({ parallel: "Base" }),
    });
    const silverId = seedUserAndCard(db, {
      id: "sport-silver",
      category: "football",
      name: "C.J. Stroud",
      setName: "Prizm",
      cardNumber: "339",
      year: 2023,
      attributes: JSON.stringify({ parallel: "Silver" }),
    });

    const baseCard = db.select().from(cards).where(eq(cards.id, baseId)).get()!;
    const silverCard = db.select().from(cards).where(eq(cards.id, silverId)).get()!;

    const mockFetch = vi.fn<typeof fetch>(async (_input, init) => {
      const body = String(init?.body ?? "");
      if (body.includes("Silver")) {
        return new Response(
          `<table><tr><td>2023 Prizm Silver</td><td>$150.00</td></tr><tr><td>2023 Prizm Silver</td><td>$160.00</td></tr></table>`,
          { status: 200 }
        );
      }
      return new Response(
        `<table><tr><td>2023 Prizm Base</td><td>$12.00</td></tr><tr><td>2023 Prizm Base</td><td>$14.00</td></tr></table>`,
        { status: 200 }
      );
    });

    const baseVal = await resolveCardValuation(db, baseCard, { fetchFn: mockFetch });
    const silverVal = await resolveCardValuation(db, silverCard, { fetchFn: mockFetch });
    expect(baseVal?.marketValueCents).toBe(1300);
    expect(silverVal?.marketValueCents).toBe(15500);
  });

  it("looks up Yu-Gi-Oh! market value from YGOPRODeck using externalId and matching set_code", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("id=89631139");
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 89631139,
              name: "Blue-Eyes White Dragon",
              card_sets: [
                {
                  set_name: "Legend of Blue Eyes White Dragon",
                  set_code: "LOB-001",
                  set_price: "24.50",
                },
              ],
              card_prices: [{ tcgplayer_price: "3.00", ebay_price: "4.00" }],
            },
          ],
        }),
        { status: 200 }
      );
    });

    const cents = await lookupYgoProDeckMarketCents("Blue-Eyes White Dragon", {
      externalId: "89631139",
      cardNumber: "LOB-001",
      fetchFn: fetchMock,
    });
    expect(cents).toBe(2450);
  });

  it("filters out art card, repack, case break, mystery, and accessory noise from comp HTML", () => {
    const html = `<table>
      <tr><td>Blue-Eyes White Dragon Art Card</td><td>$5.00</td></tr>
      <tr><td>Prizm Case Break Pick Your Team</td><td>$45.00</td></tr>
      <tr><td>Mystery Repack Graded Slab</td><td>$30.00</td></tr>
      <tr><td>Magnetic Toploader Display Case</td><td>$12.00</td></tr>
      <tr><td>2023 Prizm Victor Wembanyama #136 NM</td><td>$120.00</td></tr>
    </table>`;
    expect(extractCompPricesFromHtml(html)).toEqual([12000]);
  });

  it("strips parenthetical variant suffixes before TCG API lookups", () => {
    expect(stripCardNameSuffixes("Umbreon VMAX (Alt Art)")).toBe("Umbreon VMAX");
    expect(stripCardNameSuffixes("Dark Magician (Foil)")).toBe("Dark Magician");
    expect(stripCardNameSuffixes("Charizard ex (SIR)")).toBe("Charizard ex");
    expect(stripCardNameSuffixes("Blue-Eyes White Dragon")).toBe("Blue-Eyes White Dragon");
  });
});
