import type Database from "better-sqlite3";

/**
 * Ensures the SQLite FTS5 virtual table (`cards_fts`) and sync triggers exist,
 * backfilling any pre-existing `cards` rows when newly created.
 */
export function ensureCardsFts5(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS cards_fts USING fts5(
      card_id UNINDEXED,
      name,
      set_name,
      card_number,
      attributes,
      notes,
      tokenize='unicode61'
    );

    CREATE TRIGGER IF NOT EXISTS cards_fts_ai AFTER INSERT ON cards BEGIN
      INSERT INTO cards_fts (card_id, name, set_name, card_number, attributes, notes)
      VALUES (new.id, new.name, new.set_name, new.card_number, new.attributes, new.notes);
    END;

    CREATE TRIGGER IF NOT EXISTS cards_fts_au AFTER UPDATE ON cards BEGIN
      DELETE FROM cards_fts WHERE card_id = old.id;
      INSERT INTO cards_fts (card_id, name, set_name, card_number, attributes, notes)
      VALUES (new.id, new.name, new.set_name, new.card_number, new.attributes, new.notes);
    END;

    CREATE TRIGGER IF NOT EXISTS cards_fts_ad AFTER DELETE ON cards BEGIN
      DELETE FROM cards_fts WHERE card_id = old.id;
    END;
  `);

  const cardsCount = (sqlite.prepare("SELECT count(*) AS c FROM cards").get() as { c: number }).c;
  const ftsCount = (sqlite.prepare("SELECT count(*) AS c FROM cards_fts").get() as { c: number }).c;
  if (cardsCount > 0 && ftsCount === 0) {
    sqlite.exec(`
      INSERT INTO cards_fts (card_id, name, set_name, card_number, attributes, notes)
      SELECT id, name, set_name, card_number, attributes, notes FROM cards;
    `);
  }
}

/**
 * Formats a user search string into a safe FTS5 prefix-AND query (e.g. `"alpha"* AND "lotus"*`).
 * Returns `null` if no alphanumeric tokens exist (caller should fall back to LIKE).
 */
export function buildFts5MatchQuery(rawQuery: string): string | null {
  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}_-]/gu, ""))
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"*`).join(" AND ");
}
