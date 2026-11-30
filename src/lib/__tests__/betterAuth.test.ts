import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards, collections, user } from "@/db/schema";
import { isGoogleAuthConfigured } from "@/lib/betterAuth";

describe("Better Auth schema & user context", () => {
  it("supports creating users and scoping collections and cards to userId", () => {
    const { db, sqlite } = createDb(":memory:");
    const now = Date.now();

    db.insert(user)
      .values({
        id: "user-1",
        name: "Test Collector",
        email: "test@waxly.local",
        emailVerified: true,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      })
      .run();

    db.insert(collections)
      .values({
        id: "col-1",
        userId: "user-1",
        name: "Main Binder",
        type: "binder",
        description: "",
        createdAt: now,
      })
      .run();

    db.insert(cards)
      .values({
        id: "card-1",
        userId: "user-1",
        collectionId: "col-1",
        category: "mtg",
        name: "Black Lotus",
        setName: "Alpha",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const storedCards = db.select().from(cards).all();
    expect(storedCards).toHaveLength(1);
    expect(storedCards[0]?.userId).toBe("user-1");

    sqlite.close();
  });

  it("reports Google auth configuration status from env", () => {
    expect(typeof isGoogleAuthConfigured()).toBe("boolean");
  });
});
