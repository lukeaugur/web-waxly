import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";

let activeDb: WaxlyDb;
let activeSqlite: { close: () => void } | null = null;
let activeUserId: string | null = TEST_USER_ID;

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
    getRequestUserId: async () => activeUserId,
    withAuth:
      <TReq extends Request = Request, TArgs extends unknown[] = []>(
        handler: (req: TReq, userId: string, ...args: TArgs) => Promise<Response> | Response
      ) =>
      async (req: TReq, ...args: TArgs) => {
        if (!activeUserId) return actual.unauthorizedResponse();
        return handler(req, activeUserId, ...args);
      },
  };
});

import { GET as listCards, POST as createCard } from "../route";
import { DELETE as deleteCard, GET as getCard, PATCH as patchCard } from "../[id]/route";
import { POST as bulkCards } from "../bulk/route";

describe("Cards API routes (/api/cards, /api/cards/[id], /api/cards/bulk)", () => {
  afterEach(() => {
    activeSqlite?.close();
    activeSqlite = null;
  });

  function setupDb() {
    const { db, sqlite } = createDb(":memory:");
    ensureTestUser(db);
    activeUserId = TEST_USER_ID;
    activeDb = db;
    activeSqlite = sqlite;
    return db;
  }

  it("returns 401 when unauthenticated", async () => {
    setupDb();
    activeUserId = null;
    const res = await listCards(new Request("http://localhost/api/cards"));
    expect(res.status).toBe(401);
  });

  it("validates POST /api/cards, returns 201, and lists/filters via GET", async () => {
    setupDb();

    const badRes = await createCard(
      new Request("http://localhost/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: "mtg", name: "" }),
      })
    );
    expect(badRes.status).toBe(400);

    const createRes = await createCard(
      new Request("http://localhost/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "mtg",
          name: "Black Lotus",
          setName: "Alpha",
          cardNumber: "232",
          condition: "NM",
          status: "vaulted",
          quantity: 1,
          costBasisCents: 100000,
          marketValueCents: 500000,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { card: { id: string; name: string } };
    expect(created.card.name).toBe("Black Lotus");

    const listRes = await listCards(new Request("http://localhost/api/cards?q=Lotus&limit=10"));
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as { total: number; cards: Array<{ id: string }> };
    expect(listData.total).toBe(1);
    expect(listData.cards[0]?.id).toBe(created.card.id);
  });

  it("handles GET/PATCH/DELETE on /api/cards/[id] including 404 and bulk actions", async () => {
    setupDb();

    const missingRes = await getCard(new Request("http://localhost/api/cards/nope"), {
      params: Promise.resolve({ id: "nope" }),
    });
    expect(missingRes.status).toBe(404);

    const createRes = await createCard(
      new Request("http://localhost/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "pokemon",
          name: "Charizard",
          marketValueCents: 25000,
        }),
      })
    );
    const { card } = (await createRes.json()) as { card: { id: string } };

    const patchRes = await patchCard(
      new Request(`http://localhost/api/cards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketValueCents: 30000 }),
      }),
      { params: Promise.resolve({ id: card.id }) }
    );
    expect(patchRes.status).toBe(200);

    const detailRes = await getCard(new Request(`http://localhost/api/cards/${card.id}`), {
      params: Promise.resolve({ id: card.id }),
    });
    const detail = (await detailRes.json()) as {
      card: { marketValueCents: number };
      snapshots: Array<{ marketValueCents: number }>;
    };
    expect(detail.card.marketValueCents).toBe(30000);
    expect(detail.snapshots).toHaveLength(2);

    const bulkRes = await bulkCards(
      new Request("http://localhost/api/cards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardIds: [card.id],
          action: "status",
          status: "listed",
        }),
      })
    );
    expect(bulkRes.status).toBe(200);
    expect(((await bulkRes.json()) as { affected: number }).affected).toBe(1);

    const patchSoldRes = await patchCard(
      new Request(`http://localhost/api/cards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "sold" }),
      }),
      { params: Promise.resolve({ id: card.id }) }
    );
    expect(patchSoldRes.status).toBe(400);

    const bulkSoldRes = await bulkCards(
      new Request("http://localhost/api/cards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardIds: [card.id],
          action: "status",
          status: "sold",
        }),
      })
    );
    expect(bulkSoldRes.status).toBe(400);

    const delRes = await deleteCard(new Request(`http://localhost/api/cards/${card.id}`), {
      params: Promise.resolve({ id: card.id }),
    });
    expect(delRes.status).toBe(200);
  });

  it("increments existing card quantity instead of creating a duplicate listing", async () => {
    setupDb();

    const payload = {
      category: "pokemon",
      name: "Pikachu ex",
      setName: "Surging Sparks",
      cardNumber: "238",
      condition: "NM",
      status: "vaulted",
      quantity: 1,
      costBasisCents: 5000,
      marketValueCents: 12000,
    };

    const firstRes = await createCard(
      new Request("http://localhost/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    );
    expect(firstRes.status).toBe(201);

    const secondRes = await createCard(
      new Request("http://localhost/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, quantity: 2 }),
      })
    );
    expect(secondRes.status).toBe(200);
    const mergedData = (await secondRes.json()) as {
      merged?: boolean;
      card: { quantity: number };
    };
    expect(mergedData.merged).toBe(true);
    expect(mergedData.card.quantity).toBe(3);

    const listRes = await listCards(new Request("http://localhost/api/cards?q=Pikachu&limit=10"));
    const listData = (await listRes.json()) as { total: number; cards: Array<{ quantity: number }> };
    expect(listData.total).toBe(1);
    expect(listData.cards[0]?.quantity).toBe(3);
  });
});
