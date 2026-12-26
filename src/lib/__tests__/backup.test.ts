import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import {
  appSettings,
  cards,
  collections,
  portfolioDailySnapshots,
  priceSnapshots,
  sales,
  user,
} from "@/db/schema";
import { ensureTestUser, seedDatabase, TEST_USER_ID } from "@/db/seed";
import { exportVaultBackup, restoreVaultBackup, vaultBackupSchema } from "../backup";

describe("Vault backup and restore", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it("exports a valid backup and restores in merge and replace modes", () => {
    const source = createDb(":memory:");
    handles.push(source.sqlite);
    seedDatabase(source.db);

    const backup = exportVaultBackup(source.db, TEST_USER_ID);
    expect(vaultBackupSchema.safeParse(backup).success).toBe(true);
    expect(backup.cards.length).toBe(4);
    expect(backup.collections.length).toBeGreaterThan(0);

    // Restore into a fresh DB using replace
    const target = createDb(":memory:");
    handles.push(target.sqlite);
    ensureTestUser(target.db);

    const counts = restoreVaultBackup(target.db, backup, "replace", TEST_USER_ID);
    expect(counts.cardsCount).toBe(4);
    expect(target.db.select().from(cards).all()).toHaveLength(4);
    expect(target.db.select().from(collections).all().length).toBe(backup.collections.length);
    expect(target.db.select().from(priceSnapshots).all().length).toBe(backup.priceSnapshots.length);

    // Merge mode is idempotent when restoring the same backup again
    restoreVaultBackup(target.db, backup, "merge", TEST_USER_ID);
    expect(target.db.select().from(cards).all()).toHaveLength(4);
  });

  it("exports and restores allowlisted non-secret settings while excluding secrets", () => {
    const source = createDb(":memory:");
    handles.push(source.sqlite);

    source.db
      .insert(appSettings)
      .values([
        { userId: TEST_USER_ID, key: "csv_mapping_presets", value: '[{"id":"p1"}]', updatedAt: 1000 },
        { userId: TEST_USER_ID, key: "auto_price_snapshot", value: "false", updatedAt: 1000 },
        { userId: TEST_USER_ID, key: "gemini_api_key", value: "super-secret-key", updatedAt: 1000 },
      ])
      .run();

    const backup = exportVaultBackup(source.db, TEST_USER_ID);
    expect(backup.settings.map((s) => s.key).sort()).toEqual([
      "auto_price_snapshot",
      "csv_mapping_presets",
    ]);

    const target = createDb(":memory:");
    handles.push(target.sqlite);
    ensureTestUser(target.db);
    target.db
      .insert(appSettings)
      .values({ userId: TEST_USER_ID, key: "gemini_api_key", value: "target-secret", updatedAt: 500 })
      .run();

    restoreVaultBackup(target.db, backup, "replace", TEST_USER_ID);
    const restored = target.db.select().from(appSettings).all();
    expect(
      restored.find((r) => r.key === "csv_mapping_presets" && r.userId === TEST_USER_ID)?.value
    ).toBe('[{"id":"p1"}]');
    expect(
      restored.find((r) => r.key === "auto_price_snapshot" && r.userId === TEST_USER_ID)?.value
    ).toBe("false");
    expect(restored.find((r) => r.key === "gemini_api_key")?.value).toBe("target-secret");
  });

  it("blocks cross-tenant snapshot injection, validates searxng_url, and scopes daily snapshots", () => {
    const dbHandle = createDb(":memory:");
    handles.push(dbHandle.sqlite);
    const db = dbHandle.db;
    ensureTestUser(db);

    const otherUserId = "other-user-backup";
    db.insert(user)
      .values({
        id: otherUserId,
        name: "Other",
        email: "other@waxly.local",
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .run();

    db.insert(cards)
      .values({
        id: "user-a-card",
        userId: TEST_USER_ID,
        category: "mtg",
        name: "Black Lotus",
        condition: "NM",
        quantity: 1,
        costBasisCents: 1000,
        marketValueCents: 5000,
        createdAt: 1,
        updatedAt: 1,
      })
      .run();

    const parsed = vaultBackupSchema.parse({
      version: 1,
      exportedAt: new Date().toISOString(),
      collections: [],
      cards: [],
      priceSnapshots: [
        {
          id: "injected-snap",
          cardId: "user-a-card",
          marketValueCents: 1,
          source: "manual",
          recordedAt: 2,
        },
      ],
      sales: [],
      portfolioDailySnapshots: [
        {
          date: "2026-12-26",
          timestamp: 1000,
          marketValueCents: 1000,
          costBasisCents: 500,
          cardCount: 1,
          updatedAt: 1000,
        },
      ],
      settings: [
        { key: "searxng_url", value: "javascript:alert(1)", updatedAt: 1000 },
        { key: "daily_price_sync_enabled", value: "true", updatedAt: 1000 },
      ],
    });

    const counts = restoreVaultBackup(db, parsed, "merge", otherUserId);
    expect(counts.snapshotsCount).toBe(0);
    expect(
      db.select().from(priceSnapshots).where(eq(priceSnapshots.id, "injected-snap")).all()
    ).toHaveLength(0);

    const daily = db.select().from(portfolioDailySnapshots).all();
    expect(daily).toHaveLength(1);
    expect(daily[0]?.userId).toBe(otherUserId);

    const settingsRows = db.select().from(appSettings).all();
    expect(settingsRows.find((r) => r.key === "searxng_url")).toBeUndefined();
    expect(
      settingsRows.find((r) => r.key === "daily_price_sync_enabled" && r.userId === otherUserId)
    ).toBeDefined();
  });

  it("populates promoted columns, handles dangling FKs, migrates legacy wanted status, and preserves sale buyThesis", () => {
    const dbHandle = createDb(":memory:");
    handles.push(dbHandle.sqlite);
    const db = dbHandle.db;
    ensureTestUser(db);

    const parsed = vaultBackupSchema.parse({
      version: 1,
      exportedAt: new Date().toISOString(),
      collections: [],
      cards: [
        {
          id: "promoted-card",
          collectionId: "missing-binder",
          category: "baseball",
          name: "Shohei Ohtani",
          setName: "Topps Update",
          cardNumber: "US1",
          year: 2018,
          condition: "GRADED",
          status: "wanted",
          quantity: 1,
          costBasisCents: 5000,
          marketValueCents: 15000,
          attributes: JSON.stringify({
            imageUrl: "https://example.com/ohtani.jpg",
            gradeCompany: "PSA",
            gradeValue: "10",
            certNumber: "999",
            buyThesis: "long_term_pc",
          }),
          notes: "",
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      priceSnapshots: [],
      sales: [
        {
          id: "sale-1",
          cardId: "missing-card",
          cardName: "Sold Card",
          category: "mtg",
          setName: "Alpha",
          quantity: 1,
          costBasisCents: 1000,
          salePriceCents: 2000,
          platform: "eBay",
          buyThesis: "quick_flip",
          notes: "",
          soldAt: 2,
        },
      ],
    });

    const counts = restoreVaultBackup(db, parsed, "merge", TEST_USER_ID);
    expect(counts.cardsCount).toBe(1);
    expect(counts.salesCount).toBe(1);

    const card = db.select().from(cards).where(eq(cards.id, "promoted-card")).get();
    expect(card?.collectionId).toBeNull();
    expect(card?.status).toBe("vaulted");
    expect(card?.imageUrl).toBe("https://example.com/ohtani.jpg");
    expect(card?.gradeCompany).toBe("PSA");
    expect(card?.gradeValue).toBe("10");
    expect(card?.certNumber).toBe("999");
    expect(card?.buyThesis).toBe("long_term_pc");

    const sale = db.select().from(sales).where(eq(sales.id, "sale-1")).get();
    expect(sale?.cardId).toBeNull();
    expect(sale?.buyThesis).toBe("quick_flip");
  });
});
