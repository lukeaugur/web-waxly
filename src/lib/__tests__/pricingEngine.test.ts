import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { cards, priceSnapshots, sales, user } from "@/db/schema";
import { resolveCardValuation } from "../pricing/engine";
import {
  computeAskSpreadPercent,
  estimateCrossGradePrice,
  normalizeCompObservations,
  normalizeListedObservations,
} from "../pricing/normalize";
import { compactHistoricalSnapshots, recordCardValuation } from "../pricing/rollup";
import { parseMtgjsonEntryCents } from "../pricing/tcgSources";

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
          category: "basketball",
          quantity: 1,
          salePriceCents: 4500,
          soldAt: now - 1000,
        },
        {
          id: "sale-2",
          userId: USER_ID,
          cardName: "Victor Wembanyama",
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
  });
});
