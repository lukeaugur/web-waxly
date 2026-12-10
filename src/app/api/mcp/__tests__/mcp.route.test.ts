import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
import { cards, collections, user } from "@/db/schema";
import { createMcpToken } from "@/lib/mcpAuth";

let testDb: WaxlyDb;
let closeDb: () => void;

vi.mock("@/db", async () => {
  const actual = await vi.importActual<typeof import("@/db")>("@/db");
  return {
    ...actual,
    getDb: () => testDb,
  };
});

async function parseMcpResponse(res: Response): Promise<{
  result?: { content?: Array<{ text: string }>; isError?: boolean; tools?: Array<{ name: string }> };
  error?: { message: string };
}> {
  const text = await res.text();
  if (res.headers.get("content-type")?.includes("text/event-stream")) {
    const dataLines = text
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice(6).trim())
      .filter(Boolean);
    return JSON.parse(dataLines[dataLines.length - 1] ?? "{}");
  }
  return JSON.parse(text);
}

describe("POST /api/mcp", () => {
  beforeEach(() => {
    const conn = createDb(":memory:");
    testDb = conn.db;
    closeDb = () => conn.sqlite.close();

    const now = Date.now();
    const nowDate = new Date(now);
    testDb
      .insert(user)
      .values({
        id: "u1",
        name: "Collector",
        email: "collector@example.com",
        emailVerified: true,
        createdAt: nowDate,
        updatedAt: nowDate,
      })
      .run();

    testDb
      .insert(collections)
      .values({
        id: "b1",
        userId: "u1",
        name: "Trade Binder",
        type: "binder",
        description: "",
        createdAt: now,
      })
      .run();

    testDb
      .insert(cards)
      .values({
        id: "c1",
        userId: "u1",
        collectionId: "b1",
        category: "mtg",
        name: "Sheoldred, the Apocalypse",
        setName: "Dominaria United",
        cardNumber: "107",
        year: 2022,
        condition: "NM",
        status: "for_trade",
        quantity: 2,
        costBasisCents: 5000,
        marketValueCents: 8000,
        athCents: 8000,
        priceLocked: false,
        attributes: "{}",
        notes: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    closeDb();
  });

  it("returns 401 without a valid Bearer token", async () => {
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      })
    );
    expect(res.status).toBe(401);
  });

  it("supports read tools and blocks write tools on read-only tokens", async () => {
    const { POST } = await import("../route");
    const { rawToken } = createMcpToken(testDb, {
      userId: "u1",
      name: "Read Client",
      scope: "read",
    });

    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${rawToken}`,
    };

    const searchRes = await POST(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "search_cards", arguments: { q: "Sheoldred" } },
        }),
      })
    );
    expect(searchRes.status).toBe(200);
    const searchJson = await parseMcpResponse(searchRes);
    const searchPayload = JSON.parse(searchJson.result?.content?.[0]?.text ?? "{}");
    expect(searchPayload.total).toBe(1);
    expect(searchPayload.cards[0].name).toBe("Sheoldred, the Apocalypse");

    const writeDeniedRes = await POST(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "upsert_card",
            arguments: { category: "mtg", name: "The One Ring" },
          },
        }),
      })
    );
    const writeDeniedJson = await parseMcpResponse(writeDeniedRes);
    expect(writeDeniedJson.result?.isError).toBe(true);
    expect(writeDeniedJson.result?.content?.[0]?.text).toContain("read-only");
  });

  it("allows upsert_card and log_sale on write-scoped tokens", async () => {
    const { POST } = await import("../route");
    const { rawToken } = createMcpToken(testDb, {
      userId: "u1",
      name: "Write Client",
      scope: "write",
    });

    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${rawToken}`,
    };

    const upsertRes = await POST(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "upsert_card",
            arguments: {
              category: "mtg",
              name: "The One Ring",
              setName: "LTR",
              marketValueCents: 9500,
              costBasisCents: 7000,
            },
          },
        }),
      })
    );
    const upsertJson = await parseMcpResponse(upsertRes);
    const upsertPayload = JSON.parse(upsertJson.result?.content?.[0]?.text ?? "{}");
    expect(upsertPayload.merged).toBe(false);
    expect(upsertPayload.card.name).toBe("The One Ring");

    const saleRes = await POST(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "log_sale",
            arguments: { cardId: "c1", quantity: 1, salePriceCents: 8500 },
          },
        }),
      })
    );
    const saleJson = await parseMcpResponse(saleRes);
    const salePayload = JSON.parse(saleJson.result?.content?.[0]?.text ?? "{}");
    expect(salePayload.remainingQuantity).toBe(1);
  });
});
