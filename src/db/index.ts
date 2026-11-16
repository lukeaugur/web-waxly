import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

export type WaxlyDb = BetterSQLite3Database<typeof schema>;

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
  sqlite.pragma("foreign_keys = ON");

  const db = drizzle(sqlite, { schema });
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (fs.existsSync(migrationsFolder)) {
    migrate(db, { migrationsFolder });
  }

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
