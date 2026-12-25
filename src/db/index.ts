import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { ensureCardsFts5 } from "./fts";
import * as schema from "./schema";

export type WaxlyDb = BetterSQLite3Database<typeof schema>;

function bootstrapLegacyDbIfNeeded(sqlite: Database.Database, migrationsFolder: string) {
  const hasCardsTable = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='cards'")
    .get();
  if (!hasCardsTable) {
    return;
  }

  const hasMigrationsTable = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'")
    .get();
  if (hasMigrationsTable) {
    const row = sqlite.prepare("SELECT COUNT(*) as cnt FROM __drizzle_migrations").get() as {
      cnt: number;
    };
    if (row.cnt > 0) {
      return;
    }
  }

  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS cards_category_idx ON cards (category);
    CREATE INDEX IF NOT EXISTS cards_collection_idx ON cards (collection_id);
    CREATE INDEX IF NOT EXISTS cards_updated_idx ON cards (updated_at);
    CREATE INDEX IF NOT EXISTS price_snapshots_card_idx ON price_snapshots (card_id);
  `);

  const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
  if (!fs.existsSync(journalPath)) return;

  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
    entries?: Array<{ when: number; tag: string }>;
  };
  const firstEntry = journal.entries?.[0];
  if (!firstEntry || !/^[A-Za-z0-9_-]+$/.test(firstEntry.tag)) return;

  const resolvedBase = path.resolve(migrationsFolder);
  const resolvedSqlPath = path.resolve(resolvedBase, `${firstEntry.tag}.sql`);
  if (!resolvedSqlPath.startsWith(`${resolvedBase}${path.sep}`)) return;
  if (!fs.existsSync(resolvedSqlPath)) return;

  const hash = crypto
    .createHash("sha256")
    .update(fs.readFileSync(resolvedSqlPath, "utf8"))
    .digest("hex");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hash TEXT NOT NULL,
      created_at INTEGER
    );
  `);
  sqlite
    .prepare("INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)")
    .run(hash, firstEntry.when);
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
    sqlite.pragma("synchronous = NORMAL");
    sqlite.pragma("cache_size = -64000");
    sqlite.pragma("temp_store = MEMORY");
    sqlite.pragma("busy_timeout = 5000");
  }
  sqlite.pragma("foreign_keys = ON");

  const db = drizzle(sqlite, { schema });
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (fs.existsSync(migrationsFolder)) {
    bootstrapLegacyDbIfNeeded(sqlite, migrationsFolder);
    migrate(db, { migrationsFolder });
  }
  sqlite.exec("UPDATE cards SET status = 'vaulted' WHERE status IN ('in_deck', 'wanted')");
  sqlite.exec("UPDATE collections SET type = 'box' WHERE type = 'deck'");
  sqlite.exec(
    "UPDATE cards SET cost_basis_source = 'manual' WHERE cost_basis_cents > 0 AND cost_basis_source = 'unknown'"
  );
  ensureCardsFts5(sqlite);

  return { db, sqlite };
}

let cachedDb: WaxlyDb | null = null;

export function getDb(): WaxlyDb {
  if (cachedDb) return cachedDb;
  const dbPath = process.env.WAXLY_DB_PATH || path.join(process.cwd(), "data", "waxly.db");
  const { db } = createDb(dbPath);
  cachedDb = db;
  return cachedDb;
}
