import { describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";

let activeDb: ReturnType<typeof createDb>["db"];

vi.mock("@/db", async () => {
  const actual = await vi.importActual<typeof import("@/db")>("@/db");
  return {
    ...actual,
    getDb: () => activeDb,
  };
});

vi.mock("@/lib/authContext", async () => {
  const actual = await vi.importActual<typeof import("@/lib/authContext")>("@/lib/authContext");
  return {
    ...actual,
    withAuth: (handler: (req: Request, userId: string) => Promise<Response>) => (req: Request) =>
      handler(req, TEST_USER_ID),
  };
});

import { GET } from "../route";

describe("GET /api/export/csv", () => {
  it("exports owned cards by default and includes sold cards when includeSold=true", async () => {
    const { db, sqlite } = createDb(":memory:");
    activeDb = db;
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(collections)
        .values({
          id: "col-1",
          userId: TEST_USER_ID,
          name: "Main Binder",
          type: "binder",
          createdAt: now,
        })
        .run();
      db.insert(cards)
        .values([
          {
            id: "c-owned",
            userId: TEST_USER_ID,
            collectionId: "col-1",
            category: "mtg",
            name: "Black Lotus",
            status: "vaulted",
            quantity: 1,
            costBasisCents: 10000,
            marketValueCents: 50000,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "c-sold",
            userId: TEST_USER_ID,
            collectionId: "col-1",
            category: "mtg",
            name: "Mox Pearl",
            status: "sold",
            quantity: 0,
            costBasisCents: 5000,
            marketValueCents: 12000,
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      const ownedRes = await GET(new Request("http://localhost/api/export/csv"));
      expect(ownedRes.status).toBe(200);
      const ownedCsv = await ownedRes.text();
      expect(ownedCsv).toContain("Black Lotus");
      expect(ownedCsv).not.toContain("Mox Pearl");

      const allRes = await GET(new Request("http://localhost/api/export/csv?includeSold=true"));
      expect(allRes.status).toBe(200);
      const allCsv = await allRes.text();
      expect(allCsv).toContain("Black Lotus");
      expect(allCsv).toContain("Mox Pearl");

      const customCols = encodeURIComponent(
        JSON.stringify([
          { key: "name", header: "Card Title" },
          { key: "status", header: "State" },
        ])
      );
      const customRes = await GET(
        new Request(`http://localhost/api/export/csv?columns=${customCols}`)
      );
      expect(customRes.status).toBe(200);
      const customCsv = await customRes.text();
      expect(customCsv.split("\n")[0]).toBe("Card Title,State");
      expect(customCsv).toContain("Black Lotus,vaulted");
    } finally {
      sqlite.close();
    }
  });
});
