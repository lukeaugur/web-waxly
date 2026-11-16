import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export type WaxlyDb = BetterSQLite3Database<typeof schema>;

function ensureSchema(sqlite: Database.Database) {
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'binder',
      description TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cards (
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

    CREATE TABLE IF NOT EXISTS price_snapshots (
      id TEXT PRIMARY KEY NOT NULL,
      card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
      market_value_cents INTEGER NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      recorded_at INTEGER NOT NULL
    );
  `);
}

export function createDb(dbPath: string): { db: WaxlyDb; sqlite: Database.Database } {
  if (dbPath !== ":memory:") {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const sqlite = new Database(dbPath);
  if (dbPath !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }
  ensureSchema(sqlite);
  return { db: drizzle(sqlite, { schema }), sqlite };
}

let cachedDb: WaxlyDb | null = null;

export function getDb(): WaxlyDb {
  if (cachedDb) return cachedDb;
  const dbPath = process.env.WAXLY_DB_PATH || path.join(process.cwd(), "data", "waxly.db");
  const { db } = createDb(dbPath);
  cachedDb = db;
  return cachedDb;
}
