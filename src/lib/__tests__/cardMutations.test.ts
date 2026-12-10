import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
import { priceSnapshots, user } from "@/db/schema";
import { createCardSchema } from "@/lib/validation";
import { upsertOwnedCard } from "../cardMutations";

describe("upsertOwnedCard", () => {
  let db: WaxlyDb;
  let close: () => void;

  beforeEach(() => {
    const conn = createDb(":memory:");
    db = conn.db;
    close = () => conn.sqlite.close();

    const now = new Date();
    db.insert(user)
      .values({
        id: "u1",
        name: "Collector",
        email: "c@example.com",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    close();
  });

  it("inserts a new card with snapshot and increments quantity on matching owned card", () => {
    const payload = createCardSchema.parse({
      category: "mtg",
      name: "The One Ring",
      setName: "LTR",
      cardNumber: "246",
      condition: "NM",
      status: "vaulted",
      quantity: 1,
      costBasisCents: 6000,
      marketValueCents: 9500,
    });

    const first = upsertOwnedCard(db, "u1", payload);
    expect(first.merged).toBe(false);
    expect(first.card.quantity).toBe(1);
    expect(db.select().from(priceSnapshots).all()).toHaveLength(1);

    const second = upsertOwnedCard(db, "u1", { ...payload, quantity: 2 });
    expect(second.merged).toBe(true);
    expect(second.card.id).toBe(first.card.id);
    expect(second.card.quantity).toBe(3);
  });
});
