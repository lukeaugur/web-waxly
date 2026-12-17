import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { cards } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";

const { mockGetRequestUserId, mockResolveCardImageCandidates, dbRef } = vi.hoisted(() => ({
  mockGetRequestUserId: vi.fn(),
  mockResolveCardImageCandidates: vi.fn(),
  dbRef: { current: null as ReturnType<typeof createDb>["db"] | null },
}));

vi.mock("@/lib/authContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authContext")>();
  return {
    ...actual,
    getRequestUserId: mockGetRequestUserId,
    withAuth:
      <TReq extends Request = Request, TArgs extends unknown[] = []>(
        handler: (req: TReq, userId: string, ...args: TArgs) => Promise<Response> | Response
      ) =>
      async (req: TReq, ...args: TArgs) => {
        const userId = await mockGetRequestUserId();
        if (!userId) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
        }
        return handler(req, userId, ...args);
      },
  };
});

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: () => dbRef.current!,
  };
});

vi.mock("@/lib/images/resolver", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/images/resolver")>();
  return {
    ...actual,
    resolveCardImageCandidates: mockResolveCardImageCandidates,
  };
});

import { POST } from "../route";

describe("POST /api/scan/preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetRequestUserId.mockResolvedValue(TEST_USER_ID);
    mockResolveCardImageCandidates.mockResolvedValue({
      candidates: [
        {
          url: "https://cards.scryfall.io/normal/front/sol-ring.jpg",
          source: "scryfall",
          sourceLabel: "Scryfall",
          title: "Sol Ring",
        },
      ],
      tier2Configured: false,
    });
  });

  it("detects duplicate merges and resolves Tier 1 artwork", async () => {
    const { db, sqlite } = createDb(":memory:");
    dbRef.current = db;
    try {
      ensureTestUser(db);
      const now = Date.now();
      db.insert(cards)
        .values({
          id: "existing-1",
          userId: TEST_USER_ID,
          category: "mtg",
          name: "Sol Ring",
          setName: "Foundations",
          cardNumber: "1",
          condition: "NM",
          status: "vaulted",
          quantity: 2,
          costBasisCents: 100,
          marketValueCents: 200,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const res = await POST(
        new Request("http://localhost/api/scan/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [
              {
                id: "item-1",
                category: "mtg",
                name: "Sol Ring",
                setName: "Foundations",
                cardNumber: "1",
                condition: "NM",
              },
              {
                id: "item-2",
                category: "mtg",
                name: "Arcane Signet",
                setName: "Foundations",
                cardNumber: "2",
                condition: "NM",
              },
            ],
          }),
        })
      );

      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        previews: Array<{
          id: string;
          willMerge: boolean;
          existingQuantity: number;
          imageUrl: string | null;
        }>;
      };
      expect(json.previews).toEqual([
        {
          id: "item-1",
          willMerge: true,
          existingQuantity: 2,
          imageUrl: "https://cards.scryfall.io/normal/front/sol-ring.jpg",
        },
        {
          id: "item-2",
          willMerge: false,
          existingQuantity: 0,
          imageUrl: "https://cards.scryfall.io/normal/front/sol-ring.jpg",
        },
      ]);
    } finally {
      sqlite.close();
    }
  });
});
