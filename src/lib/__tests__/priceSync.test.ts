import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { appSettings, cards, priceSnapshots } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import {
  buildSyncDedupeKey,
  runDailyPriceSync,
  syncSingleCardPrice,
} from "../priceSync";

describe("runDailyPriceSync", () => {
  it("updates MTG (Scryfall) and Sports (130point) prices without API keys and records price_snapshots", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values([
          {
            id: "mtg-1",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Sheoldred, the Apocalypse",
            setName: "Dominaria United",
            cardNumber: "107",
            condition: "NM",
            quantity: 1,
            costBasisCents: 5000,
            marketValueCents: 6000,
            attributes: '{"finish":"nonfoil"}',
            notes: "",
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "bb-1",
            userId: TEST_USER_ID,
            category: "baseball",
            name: "Shohei Ohtani",
            setName: "Topps",
            cardNumber: "1",
            year: 2024,
            condition: "NM",
            quantity: 1,
            costBasisCents: 1000,
            marketValueCents: 1200,
            attributes: "{}",
            notes: "",
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const host = new URL(url).hostname;
        if (host === "api.scryfall.com") {
          return new Response(JSON.stringify({ prices: { usd: "79.99" } }), { status: 200 });
        }
        if (host === "back.130point.com") {
          return new Response(
            "<div>Sold for $24.00</div><div>Sold for $26.00</div>",
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      }) as unknown as typeof fetch;

      const summary = await runDailyPriceSync(db, { force: true, fetchFn: mockFetch });
      expect(summary.totalCards).toBe(2);
      expect(summary.updated).toBe(2);
      expect(summary.failed).toBe(0);

      const mtgRow = db.select().from(cards).where(eq(cards.id, "mtg-1")).get();
      const bbRow = db.select().from(cards).where(eq(cards.id, "bb-1")).get();
      expect(mtgRow?.marketValueCents).toBe(7999);
      expect(bbRow?.marketValueCents).toBe(2500);

      const snaps = db.select().from(priceSnapshots).all();
      expect(snaps).toHaveLength(2);
      expect(snaps.every((s) => s.source === "api")).toBe(true);

      // Running again without force skips fresh cards within 24h
      const secondRun = await runDailyPriceSync(db, { force: false, fetchFn: mockFetch });
      expect(secondRun.updated).toBe(0);
      expect(secondRun.skipped).toBe(2);
      expect(secondRun.remainingStale).toBe(0);
    } finally {
      sqlite.close();
    }
  });

  it("syncs stalest cards first up to batchSize and reports remainingStale", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      const day = 86_400_000;
      db.insert(cards)
        .values([
          {
            id: "old-card",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Sol Ring",
            setName: "C21",
            cardNumber: "1",
            condition: "NM",
            quantity: 1,
            costBasisCents: 100,
            marketValueCents: 200,
            lastPriceSyncAt: now - 10 * day,
            attributes: "{}",
            notes: "",
            createdAt: now - 20 * day,
            updatedAt: now - 10 * day,
          },
          {
            id: "never-synced",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Rhystic Study",
            setName: "PCY",
            cardNumber: "45",
            condition: "NM",
            quantity: 1,
            costBasisCents: 1000,
            marketValueCents: 4000,
            lastPriceSyncAt: null,
            attributes: "{}",
            notes: "",
            createdAt: now - 20 * day,
            updatedAt: now - 20 * day,
          },
        ])
        .run();

      const syncedUrls: string[] = [];
      const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
        syncedUrls.push(String(input));
        return new Response(
          JSON.stringify({ prices: { usd: "45.00" } }),
          { status: 200 }
        );
      }) as unknown as typeof fetch;

      const summary = await runDailyPriceSync(db, { batchSize: 1, fetchFn: mockFetch });
      expect(summary.checked).toBe(1);
      expect(summary.updated).toBe(1);
      expect(summary.remainingStale).toBe(1);
      // Never-synced card should be prioritized before the 10-day-old card
      expect(syncedUrls[0]).toContain("Rhystic");
    } finally {
      sqlite.close();
    }
  });

  it("skips price-locked cards even when force=true", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values({
          id: "locked-card",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Custom Slab",
          setName: "Alpha",
          cardNumber: "1",
          condition: "GRADED",
          quantity: 1,
          costBasisCents: 10000,
          marketValueCents: 50000,
          priceLocked: true,
          attributes: "{}",
          notes: "",
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const mockFetch = vi.fn(async () => {
        throw new Error("Should not fetch locked cards");
      }) as unknown as typeof fetch;

      const summary = await runDailyPriceSync(db, { force: true, fetchFn: mockFetch });
      expect(summary.checked).toBe(0);
      expect(summary.skipped).toBe(1);
      expect(mockFetch).not.toHaveBeenCalled();
    } finally {
      sqlite.close();
    }
  });

  it("reports skipReasons breakdown for locked, fresh, and noData cards", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values([
          {
            id: "p1",
            userId: TEST_USER_ID,
            category: "baseball",
            name: "Locked Card",
            status: "vaulted",
            quantity: 1,
            priceLocked: true,
            costBasisCents: 1000,
            marketValueCents: 2000,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "p2",
            userId: TEST_USER_ID,
            category: "baseball",
            name: "Fresh Card",
            status: "vaulted",
            quantity: 1,
            priceLocked: false,
            lastPriceSyncAt: now - 1000,
            costBasisCents: 1000,
            marketValueCents: 2000,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "p3",
            userId: TEST_USER_ID,
            category: "baseball",
            name: "No Data Card",
            status: "vaulted",
            quantity: 1,
            priceLocked: false,
            lastPriceSyncAt: null,
            costBasisCents: 1000,
            marketValueCents: 0,
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      const fetchMock = vi.fn(async () => new Response("{}", { status: 404 }));
      const summary = await runDailyPriceSync(db, {
        userId: TEST_USER_ID,
        force: false,
        fetchFn: fetchMock as unknown as typeof fetch,
      });

      expect(summary.skipReasons).toEqual({
        locked: 1,
        fresh: 1,
        noData: 1,
        lowConfidencePreserved: 0,
      });
      expect(summary.skipped).toBe(3);
    } finally {
      sqlite.close();
    }
  });

  it("scopes sync to cardIds and reports incremental progress", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values([
          {
            id: "target-1",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Sol Ring",
            setName: "Commander",
            cardNumber: "1",
            condition: "NM",
            quantity: 1,
            costBasisCents: 100,
            marketValueCents: 100,
            attributes: "{}",
            notes: "",
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "other-2",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Arcane Signet",
            setName: "Commander",
            cardNumber: "2",
            condition: "NM",
            quantity: 1,
            costBasisCents: 100,
            marketValueCents: 100,
            attributes: "{}",
            notes: "",
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      const progressEvents: Array<[number, number]> = [];
      const mockFetch = vi.fn(async () =>
        new Response(JSON.stringify({ prices: { usd: "2.50" } }), { status: 200 })
      ) as unknown as typeof fetch;

      const summary = await runDailyPriceSync(db, {
        userId: TEST_USER_ID,
        cardIds: ["target-1"],
        force: true,
        fetchFn: mockFetch,
        onProgress: (checked, total) => {
          progressEvents.push([checked, total]);
        },
      });

      expect(summary.totalCards).toBe(1);
      expect(summary.checked).toBe(1);
      expect(summary.updated).toBe(1);
      expect(progressEvents[0]).toEqual([0, 1]);
      expect(progressEvents[progressEvents.length - 1]).toEqual([1, 1]);
    } finally {
      sqlite.close();
    }
  });

  it("processes full vault across hidden chunks when batchSize=0 while reporting total progress", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      const rows = Array.from({ length: 5 }, (_, idx) => ({
        id: `chunk-card-${idx}`,
        userId: TEST_USER_ID,
        category: "mtg" as const,
        name: `Test Card ${idx}`,
        setName: "Foundations",
        cardNumber: String(idx + 1),
        condition: "NM" as const,
        quantity: 1,
        costBasisCents: 100,
        marketValueCents: 100,
        attributes: "{}",
        notes: "",
        createdAt: now,
        updatedAt: now,
      }));
      db.insert(cards).values(rows).run();

      const progressEvents: Array<[number, number]> = [];
      const mockFetch = vi.fn(async () =>
        new Response(JSON.stringify({ prices: { usd: "3.00" } }), { status: 200 })
      ) as unknown as typeof fetch;

      const summary = await runDailyPriceSync(db, {
        userId: TEST_USER_ID,
        batchSize: 0,
        chunkSize: 2,
        force: true,
        fetchFn: mockFetch,
        onProgress: (checked, total) => {
          progressEvents.push([checked, total]);
        },
      });

      expect(summary.totalCards).toBe(5);
      expect(summary.checked).toBe(5);
      expect(summary.updated).toBe(5);
      expect(summary.remainingStale).toBe(0);
      expect(progressEvents[0]).toEqual([0, 5]);
      expect(progressEvents[progressEvents.length - 1]).toEqual([5, 5]);
      expect(progressEvents.every(([, total]) => total === 5)).toBe(true);
    } finally {
      sqlite.close();
    }
  });

  it("produces distinct dedupe keys for PSA 9 vs PSA 10 and parallel variants", () => {
    const base = {
      id: "c1",
      userId: TEST_USER_ID,
      collectionId: null,
      category: "baseball" as const,
      name: "Shohei Ohtani",
      setName: "Topps Chrome",
      cardNumber: "1",
      year: 2023,
      condition: "GRADED" as const,
      status: "vaulted" as const,
      quantity: 1,
      costBasisCents: 1000,
      costBasisSource: "manual" as const,
      marketValueCents: 5000,
      listedPriceCents: 0,
      priceLocked: false,
      priceConfidence: null,
      priceSampleCount: 0,
      athCents: 5000,
      prev30dCents: 0,
      lastPriceSyncAt: null,
      lastPriceSyncStatus: null,
      imageUrl: null,
      gradeCompany: "PSA",
      gradeValue: "9",
      certNumber: null,
      buyThesis: null,
      attributes: JSON.stringify({ parallel: "Base" }),
      notes: "",
      createdAt: 1,
      updatedAt: 1,
    };

    const psa10 = { ...base, id: "c2", gradeValue: "10" };
    const silverPrizm = {
      ...base,
      id: "c3",
      attributes: JSON.stringify({ parallel: "Silver Prizm" }),
    };

    expect(buildSyncDedupeKey(base)).not.toBe(buildSyncDedupeKey(psa10));
    expect(buildSyncDedupeKey(base)).not.toBe(buildSyncDedupeKey(silverPrizm));
    expect(buildSyncDedupeKey(psa10)).not.toBe(buildSyncDedupeKey(silverPrizm));
  });

  it("enforces cross-tenant userId isolation on syncSingleCardPrice", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values({
          id: "user-a-card",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Black Lotus",
          condition: "NM",
          quantity: 1,
          costBasisCents: 10000,
          marketValueCents: 20000,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      await expect(
        syncSingleCardPrice(db, "user-a-card", { userId: "other-user-id" })
      ).rejects.toThrow("Card not found");
    } finally {
      sqlite.close();
    }
  });

  it("marks summary cancelled and skips post-processing when shouldCancel triggers", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values([
          {
            id: "cancel-1",
            userId: TEST_USER_ID,
            category: "mtg",
            name: "Sol Ring",
            condition: "NM",
            quantity: 1,
            costBasisCents: 100,
            marketValueCents: 200,
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      const summary = await runDailyPriceSync(db, {
        userId: TEST_USER_ID,
        force: true,
        shouldCancel: () => true,
        fetchFn: vi.fn() as unknown as typeof fetch,
      });

      expect(summary.cancelled).toBe(true);
      expect(summary.checked).toBe(0);
      const summaryRow = db
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, "last_price_sync_summary"))
        .get();
      expect(summaryRow?.value).toMatch(/^Cancelled:/);
    } finally {
      sqlite.close();
    }
  });

  it("reuses lookup cache across chunk boundaries for identical variants", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      const identical = {
        userId: TEST_USER_ID,
        category: "mtg" as const,
        name: "Sol Ring",
        setName: "Commander",
        cardNumber: "1",
        condition: "NM" as const,
        quantity: 1,
        costBasisCents: 100,
        marketValueCents: 100,
        attributes: "{}",
        notes: "",
        createdAt: now,
        updatedAt: now,
      };
      db.insert(cards)
        .values([
          { id: "dup-1", ...identical },
          { id: "dup-2", ...identical },
        ])
        .run();

      const mockFetch = vi.fn(async () =>
        new Response(JSON.stringify({ prices: { usd: "4.00" } }), { status: 200 })
      ) as unknown as typeof fetch;

      const summary = await runDailyPriceSync(db, {
        userId: TEST_USER_ID,
        chunkSize: 1,
        force: true,
        fetchFn: mockFetch,
      });

      expect(summary.updated).toBe(2);
      // One MTG valuation hits multiple upstream sources (e.g. Scryfall, TCGCSV, MTGJSON).
      // Verify the second chunk reused the cache by ensuring the same URL wasn't fetched twice.
      const requestedUrls = (mockFetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
        (call) => String(call[0])
      );
      expect(new Set(requestedUrls).size).toBe(requestedUrls.length);
    } finally {
      sqlite.close();
    }
  });

  it("sanitizes long multiline upstream errors before recording them in sync summary", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values({
          id: "err-card",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Broken Card",
          setName: "Alpha",
          cardNumber: "1",
          condition: "NM",
          quantity: 1,
          costBasisCents: 100,
          marketValueCents: 100,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const longErr = `Upstream\nfailure\n${"x".repeat(300)}`;
      const mockFetch = vi.fn(async () => {
        throw new Error(longErr);
      }) as unknown as typeof fetch;

      const summary = await runDailyPriceSync(db, {
        userId: TEST_USER_ID,
        force: true,
        fetchFn: mockFetch,
      });

      if (summary.failed > 0) {
        expect(summary.errors[0]).not.toContain("\n");
        expect(summary.errors[0]!.length).toBeLessThan(200);
      }
      expect(summary.checked).toBe(1);
    } finally {
      sqlite.close();
    }
  });
});
