import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
import { cards, user } from "@/db/schema";
import { TEST_USER_ID } from "@/db/seed";

let activeDb: WaxlyDb;
let activeSqlite: { close: () => void } | null = null;

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: () => activeDb,
  };
});

vi.mock("@/lib/authContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authContext")>();
  return {
    ...actual,
    getRequestUserId: async () => TEST_USER_ID,
    withAuth:
      <TReq extends Request = Request, TArgs extends unknown[] = []>(
        handler: (req: TReq, userId: string, ...args: TArgs) => Promise<Response> | Response
      ) =>
      (req: TReq, ...args: TArgs) =>
        handler(req, TEST_USER_ID, ...args),
  };
});

vi.mock("@/lib/images/resolver", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/images/resolver")>();
  return {
    ...actual,
    resolveCardImageCandidates: vi.fn(async () => ({
      candidates: [
        {
          url: "https://cards.scryfall.io/normal/front/1/2/123.jpg",
          source: "scryfall" as const,
          sourceLabel: "Scryfall",
          title: "Lightning Bolt",
          subtitle: "Alpha #161",
        },
      ],
      tier2Configured: false,
    })),
  };
});

import { GET, PATCH } from "../route";

describe("Card Image API route (/api/cards/[id]/image)", () => {
  afterEach(() => {
    activeSqlite?.close();
    activeSqlite = null;
  });

  function seedCard(id = "card-img-1") {
    const created = createDb(":memory:");
    activeDb = created.db;
    activeSqlite = created.sqlite;
    const now = Date.now();
    activeDb
      .insert(user)
      .values({
        id: TEST_USER_ID,
        name: "Test User",
        email: "test@waxly.local",
        emailVerified: false,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      })
      .run();
    activeDb
      .insert(cards)
      .values({
        id,
        userId: TEST_USER_ID,
        collectionId: null,
        category: "mtg",
        name: "Lightning Bolt",
        setName: "Alpha",
        cardNumber: "161",
        year: 1993,
        condition: "NM",
        status: "vaulted",
        quantity: 1,
        costBasisCents: 1000,
        costBasisSource: "manual",
        marketValueCents: 2000,
        listedPriceCents: 0,
        priceLocked: false,
        attributes: "{}",
        notes: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }

  it("GET returns resolved image candidates for an owned card", async () => {
    seedCard();
    const res = await GET(new Request("http://localhost/api/cards/card-img-1/image"), {
      params: Promise.resolve({ id: "card-img-1" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      candidates: Array<{ url: string; source: string }>;
      tier2Configured: boolean;
    };
    expect(body.candidates).toHaveLength(1);
    expect(body.candidates[0]?.url).toBe("https://cards.scryfall.io/normal/front/1/2/123.jpg");
  });

  it("PATCH validates https URLs, updates cards.imageUrl, and supports clearing", async () => {
    seedCard();

    const invalidRes = await PATCH(
      new Request("http://localhost/api/cards/card-img-1/image", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: "http://127.0.0.1/bad.jpg" }),
      }),
      { params: Promise.resolve({ id: "card-img-1" }) }
    );
    expect(invalidRes.status).toBe(400);

    const saveRes = await PATCH(
      new Request("http://localhost/api/cards/card-img-1/image", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: "https://cards.scryfall.io/normal/front/1/2/123.jpg" }),
      }),
      { params: Promise.resolve({ id: "card-img-1" }) }
    );
    expect(saveRes.status).toBe(200);
    const saved = (await saveRes.json()) as {
      imageUrl: string | null;
      card: { imageUrl: string | null };
    };
    expect(saved.card.imageUrl).toBe("https://cards.scryfall.io/normal/front/1/2/123.jpg");

    const clearRes = await PATCH(
      new Request("http://localhost/api/cards/card-img-1/image", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: null }),
      }),
      { params: Promise.resolve({ id: "card-img-1" }) }
    );
    expect(clearRes.status).toBe(200);
    const cleared = (await clearRes.json()) as { card: { imageUrl: string | null } };
    expect(cleared.card.imageUrl).toBeNull();
  });
});
