import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export function openPricerDb(dbPath: string): Database.Database {
  if (dbPath !== ":memory:") {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(dbPath);
  if (dbPath !== ":memory:") {
    db.pragma("journal_mode = WAL");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS comp_cache (
      cache_key TEXT PRIMARY KEY,
      query TEXT NOT NULL,
      platform TEXT NOT NULL,
      source TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS csv_price_index (
      id TEXT PRIMARY KEY,
      normalized_name TEXT NOT NULL,
      title TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      platform TEXT NOT NULL DEFAULT 'csv',
      grade TEXT,
      source_file TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS csv_price_index_name_idx ON csv_price_index(normalized_name);
    CREATE INDEX IF NOT EXISTS comp_cache_fetched_idx ON comp_cache(fetched_at);

    CREATE TABLE IF NOT EXISTS checklist_cache (
      url TEXT PRIMARY KEY,
      set_name TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS price_observations (
      id TEXT PRIMARY KEY,
      query_normalized TEXT NOT NULL,
      title TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      platform TEXT NOT NULL,
      grade TEXT,
      source TEXT NOT NULL,
      observed_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS price_observations_q_idx ON price_observations(query_normalized, observed_at);
  `);

  return db;
}
