import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards, collections, priceSnapshots } from "@/db/schema";
import { seedDatabase } from "@/db/seed";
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

    const counts = restoreVaultBackup(target.db, backup, "replace");
    expect(counts.cardsCount).toBe(4);
    expect(target.db.select().from(cards).all()).toHaveLength(4);
    expect(target.db.select().from(collections).all().length).toBe(backup.collections.length);
    expect(target.db.select().from(priceSnapshots).all().length).toBe(backup.priceSnapshots.length);

    // Merge mode is idempotent when restoring the same backup again
    restoreVaultBackup(target.db, backup, "merge");
    expect(target.db.select().from(cards).all()).toHaveLength(4);
  });
});
