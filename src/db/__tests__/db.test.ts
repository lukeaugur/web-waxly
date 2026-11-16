import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "../index";
import { cards } from "../schema";
import { seedDatabase } from "../seed";

describe("SQLite database integration", () => {
  const handles: Array<{ close: () => void }> = [];

  afterEach(() => {
    while (handles.length > 0) {
      handles.pop()?.close();
    }
  });

  it("initializes schema and seeds sample cards idempotently", () => {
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
});
