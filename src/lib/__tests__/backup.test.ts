import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { appSettings, cards, collections, priceSnapshots } from "@/db/schema";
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

    const backup = exportVaultBackup(source.db);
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
        { key: "tracked_master_sets", value: '[{"id":"s1"}]', updatedAt: 1000 },
        { key: "liquidation_fee_percent", value: "14.25", updatedAt: 1000 },
        { key: "thecardapi_api_key", value: "super-secret-key", updatedAt: 1000 },
      ])
      .run();

    const backup = exportVaultBackup(source.db);
    expect(backup.settings.map((s) => s.key).sort()).toEqual([
      "liquidation_fee_percent",
      "tracked_master_sets",
    ]);

    const target = createDb(":memory:");
    handles.push(target.sqlite);
    ensureTestUser(target.db);
    target.db
      .insert(appSettings)
      .values({ key: "thecardapi_api_key", value: "target-secret", updatedAt: 500 })
      .run();

    restoreVaultBackup(target.db, backup, "replace", TEST_USER_ID);
    const restored = target.db.select().from(appSettings).all();
    expect(restored.find((r) => r.key === "tracked_master_sets")?.value).toBe('[{"id":"s1"}]');
    expect(restored.find((r) => r.key === "liquidation_fee_percent")?.value).toBe("14.25");
    expect(restored.find((r) => r.key === "thecardapi_api_key")?.value).toBe("target-secret");
  });
});
