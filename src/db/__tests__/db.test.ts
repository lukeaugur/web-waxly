import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "../index";
import { cards, collections } from "../schema";
import { seedDatabase } from "../seed";

describe("SQLite database integration", () => {
  const handles: Array<{ close: () => void }> = [];
  const tempFiles: string[] = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
    while (tempFiles.length > 0) {
      const f = tempFiles.pop();
      if (f && fs.existsSync(f)) fs.unlinkSync(f);
    }
  });

  it("initializes schema via migrations and seeds sample cards idempotently", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);

    const first = seedDatabase(db);
    expect(first.skipped).toBe(false);
    expect(first.insertedCards).toBe(4);

    const second = seedDatabase(db);
    expect(second.skipped).toBe(true);
    expect(second.insertedCards).toBe(0);

    const rows = db.select().from(cards).all();
    expect(rows).toHaveLength(4);

    const mtg = db.select().from(cards).where(eq(cards.category, "mtg")).all();
    expect(mtg).toHaveLength(1);
    expect(mtg[0].name).toBe("Sheoldred, the Apocalypse");
  });

  it("unassigns cards when their collection is deleted (ON DELETE SET NULL)", () => {
    const { db, sqlite } = createDb(":memory:");
    handles.push(sqlite);
    seedDatabase(db);

    const allCols = db.select().from(collections).all();
    expect(allCols.length).toBeGreaterThan(0);

    db.delete(collections).where(eq(collections.id, allCols[0].id)).run();

    const remainingCards = db.select().from(cards).all();
    expect(remainingCards).toHaveLength(4);
    expect(remainingCards.some((c) => c.collectionId === null)).toBe(true);
  });

  it("upgrades an existing pre-migration database without failing", () => {
    const tmpDb = path.join(os.tmpdir(), `waxly-legacy-${Date.now()}.db`);
    tempFiles.push(tmpDb);

    const legacy = new Database(tmpDb);
    legacy.exec(`
      CREATE TABLE collections (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'binder',
        description TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
      CREATE TABLE cards (
        id TEXT PRIMARY KEY NOT NULL,
        collection_id TEXT REFERENCES collections(id) ON DELETE SET NULL,
        category TEXT NOT NULL,
        name TEXT NOT NULL,
        set_name TEXT NOT NULL DEFAULT '',
        card_number TEXT NOT NULL DEFAULT '',
        year INTEGER,
        condition TEXT NOT NULL DEFAULT 'NM',
        quantity INTEGER NOT NULL DEFAULT 1,
        cost_basis_cents INTEGER NOT NULL DEFAULT 0,
        market_value_cents INTEGER NOT NULL DEFAULT 0,
        attributes TEXT NOT NULL DEFAULT '{}',
        notes TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE price_snapshots (
        id TEXT PRIMARY KEY NOT NULL,
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
        market_value_cents INTEGER NOT NULL,
        source TEXT NOT NULL DEFAULT 'manual',
        recorded_at INTEGER NOT NULL
      );
      CREATE TABLE __drizzle_migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        hash TEXT NOT NULL,
        created_at INTEGER
      );
    `);
    legacy.close();

    const { db, sqlite } = createDb(tmpDb);
    handles.push(sqlite);
    const rows = db.select().from(cards).all();
    expect(rows).toEqual([]);
  });
});
