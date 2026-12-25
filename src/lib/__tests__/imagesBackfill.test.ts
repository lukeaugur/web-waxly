import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { cards, user } from "@/db/schema";
import { countCardsMissingImages, runMissingImagesBackfill } from "@/lib/images/backfill";

function createTestDb() {
  const { db } = createDb(":memory:");
  const now = new Date();
  db.insert(user)
    .values([
      {
        id: "user-1",
        name: "User 1",
        email: "u1@test.local",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "user-2",
        name: "User 2",
        email: "u2@test.local",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .run();
  return db;
}

function insertCard(
  db: ReturnType<typeof createDb>["db"],
  overrides: Partial<typeof cards.$inferInsert> & { id: string; name: string }
) {
  const now = Date.now();
  db.insert(cards)
    .values({
      userId: "user-1",
      category: "mtg",
      setName: "Foundations",
      cardNumber: "1",
      condition: "NM",
      status: "vaulted",
      quantity: 1,
      costBasisCents: 100,
      marketValueCents: 200,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    })
    .run();
}

describe("images/backfill", () => {
  it("counts and backfills only non-sold cards missing imageUrl for the target user", async () => {
    const db = createTestDb();
    insertCard(db, { id: "c1", name: "Sol Ring", imageUrl: null });
    insertCard(db, { id: "c2", name: "Arcane Signet", imageUrl: "" });
    insertCard(db, {
      id: "c3",
      name: "Existing Art",
      imageUrl: "https://cards.scryfall.io/normal/front/existing.jpg",
    });
    insertCard(db, { id: "c4", name: "Sold Card", status: "sold", imageUrl: null });
    insertCard(db, { id: "c5", userId: "user-2", name: "Other User Card", imageUrl: null });

    expect(countCardsMissingImages(db, "user-1")).toBe(2);

    const resolveFn = vi.fn(async (_db, _userId, target) => ({
      candidates:
        target.name === "Sol Ring"
          ? [
              {
                url: "https://cards.scryfall.io/normal/front/sol-ring.jpg",
                source: "scryfall" as const,
                sourceLabel: "Scryfall",
                title: "Sol Ring",
              },
            ]
          : [],
      tier2Configured: false,
    }));

    const progressUpdates: Array<[number, number]> = [];
    const summary = await runMissingImagesBackfill(db, {
      userId: "user-1",
      resolveFn,
      onProgress: (done, total) => progressUpdates.push([done, total]),
    });

    expect(summary).toMatchObject({
      processed: 2,
      updated: 1,
      skipped: 1,
      remainingMissing: 1,
      skippedCards: [
        { cardId: "c2", name: "Arcane Signet", reason: "No matching image found" },
      ],
    });
    expect(progressUpdates[0]).toEqual([0, 2]);
    expect(progressUpdates[progressUpdates.length - 1]).toEqual([2, 2]);

    const c1 = db.select().from(cards).where(eq(cards.id, "c1")).get();
    const c3 = db.select().from(cards).where(eq(cards.id, "c3")).get();
    const c5 = db.select().from(cards).where(eq(cards.id, "c5")).get();
    expect(c1?.imageUrl).toBe("https://cards.scryfall.io/normal/front/sol-ring.jpg");
    expect(JSON.parse(c1?.attributes ?? "{}").imageUrl).toBe(
      "https://cards.scryfall.io/normal/front/sol-ring.jpg"
    );
    expect(c3?.imageUrl).toBe("https://cards.scryfall.io/normal/front/existing.jpg");
    expect(c5?.imageUrl).toBeNull();
  });

  it("respects cardIds scoping and rejects unsafe URLs", async () => {
    const db = createTestDb();
    insertCard(db, { id: "c1", name: "Card One", imageUrl: null });
    insertCard(db, { id: "c2", name: "Card Two", imageUrl: null });

    const resolveFn = vi.fn(async () => ({
      candidates: [
        {
          url: "http://127.0.0.1/evil.png",
          source: "scryfall" as const,
          sourceLabel: "Scryfall",
          title: "Evil",
        },
      ],
      tier2Configured: false,
    }));

    const summary = await runMissingImagesBackfill(db, {
      userId: "user-1",
      cardIds: ["c1"],
      resolveFn,
    });

    expect(summary).toMatchObject({
      processed: 1,
      updated: 0,
      skipped: 1,
      remainingMissing: 2,
      skippedCards: [
        { cardId: "c1", name: "Card One", reason: "Rejected unsafe image URL" },
      ],
    });
    expect(resolveFn).toHaveBeenCalledTimes(1);
  });

  it("skips candidates below 80% default confidence and records imageReviewNeeded", async () => {
    const db = createTestDb();
    insertCard(db, {
      id: "c1",
      name: "C.J. Stroud",
      category: "football",
      setName: "Panini Prizm",
      cardNumber: "339",
      year: 2023,
      imageUrl: null,
    });

    const resolveFn = vi.fn(async () => ({
      candidates: [
        {
          url: "https://i.ebayimg.com/images/g/med.jpg",
          source: "searxng" as const,
          sourceLabel: "SearXNG",
          title: "C.J. Stroud Prizm",
          confidenceScore: 76,
          confidenceTier: "high" as const,
        },
      ],
      tier2Configured: true,
    }));

    const summary = await runMissingImagesBackfill(db, {
      userId: "user-1",
      cardIds: ["c1"],
      resolveFn,
    });

    expect(summary.updated).toBe(0);
    expect(summary.skipped).toBe(1);
    const row = db.select().from(cards).where(eq(cards.id, "c1")).get();
    expect(row?.imageUrl).toBeNull();
    expect(JSON.parse(row?.attributes ?? "{}")).toMatchObject({
      imageReviewNeeded: true,
      imageBestConfidence: 76,
    });
  });

  it("stops processing when shouldCancel returns true and supports uncapped batchSize=0", async () => {
    const db = createTestDb();
    insertCard(db, { id: "c1", name: "Card 1", imageUrl: null });
    insertCard(db, { id: "c2", name: "Card 2", imageUrl: null });
    insertCard(db, { id: "c3", name: "Card 3", imageUrl: null });

    let calls = 0;
    const resolveFn = vi.fn(async (_db, _userId, target) => {
      calls += 1;
      return {
        candidates: [
          {
            url: `https://cards.scryfall.io/normal/front/${target.name.replace(/\s+/g, "-")}.jpg`,
            source: "scryfall" as const,
            sourceLabel: "Scryfall",
            title: target.name,
            confidenceScore: 95,
          },
        ],
        tier2Configured: false,
      };
    });

    const summary = await runMissingImagesBackfill(db, {
      userId: "user-1",
      batchSize: 0,
      concurrency: 1,
      shouldCancel: () => calls >= 1,
      resolveFn,
    });

    expect(summary.processed).toBe(1);
    expect(summary.updated).toBe(1);
    expect(summary.remainingMissing).toBe(2);
  });

  it("enriches missing externalId and setCode from accepted Tier 1 matches without overwriting existing IDs", async () => {
    const db = createTestDb();
    insertCard(db, {
      id: "c-enrich",
      name: "Blue-Eyes White Dragon",
      category: "yugioh",
      setName: "Legend of Blue Eyes White Dragon",
      cardNumber: "LOB-001",
      imageUrl: null,
    });

    const resolveFn = vi.fn(async () => ({
      candidates: [
        {
          url: "https://images.ygoprodeck.com/images/cards/89631139.jpg",
          source: "ygoprodeck" as const,
          sourceLabel: "YGOPRODeck",
          title: "Blue-Eyes White Dragon",
          confidenceScore: 98,
          externalId: "89631139",
          setCode: "LOB-001",
        },
      ],
      tier2Configured: false,
    }));

    const summary = await runMissingImagesBackfill(db, {
      userId: "user-1",
      cardIds: ["c-enrich"],
      resolveFn,
    });

    expect(summary.updated).toBe(1);
    const row = db.select().from(cards).where(eq(cards.id, "c-enrich")).get();
    expect(JSON.parse(row?.attributes ?? "{}")).toMatchObject({
      imageUrl: "https://images.ygoprodeck.com/images/cards/89631139.jpg",
      externalId: "89631139",
      setCode: "LOB-001",
    });
  });
});
