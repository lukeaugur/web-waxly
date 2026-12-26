import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
import { catalogCards, catalogSets } from "@/db/schema";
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

import { GET as getAnalyzeStatus, POST as postAnalyze } from "../analyze/route";
import { GET as getScanMatches } from "../matches/route";
import { POST as postPreprocess } from "../preprocess/route";

describe("Scanner API routes (/api/scan/*)", () => {
  const origGemini = process.env.GEMINI_API_KEY;
  const origOpenAi = process.env.OPENAI_API_KEY;

  afterEach(() => {
    process.env.GEMINI_API_KEY = origGemini;
    process.env.OPENAI_API_KEY = origOpenAi;
    activeSqlite?.close();
    activeSqlite = null;
  });

  it("reports aiEnabled=false and returns 501 when no Vision AI keys are configured", async () => {
    const { db, sqlite } = createDb(":memory:");
    activeDb = db;
    activeSqlite = sqlite;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const statusRes = await getAnalyzeStatus(new Request("http://localhost/api/scan/analyze"));
    expect(statusRes.status).toBe(200);
    expect((await statusRes.json()) as { aiEnabled: boolean }).toEqual({
      aiEnabled: false,
      provider: null,
      providerLabel: null,
    });

    const postRes = await postAnalyze(
      new Request("http://localhost/api/scan/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: "A".repeat(64) }),
      })
    );
    expect(postRes.status).toBe(501);
  });

  it("validates preprocess payloads and returns catalog scan matches", async () => {
    const { db, sqlite } = createDb(":memory:");
    activeDb = db;
    activeSqlite = sqlite;
    const now = Date.now();

    db.insert(catalogSets)
      .values({
        id: "mtg:lea",
        category: "mtg",
        setCode: "lea",
        name: "Limited Edition Alpha",
        releaseYear: 1993,
        cardCount: 295,
        installed: true,
        updatedAt: now,
      })
      .run();

    db.insert(catalogCards)
      .values({
        id: "mtg:bolt",
        setId: "mtg:lea",
        category: "mtg",
        name: "Lightning Bolt",
        cardNumber: "161",
        year: 1993,
        rarity: "Common",
        finishOptions: '["nonfoil"]',
        imageUrl: "https://example.com/bolt.jpg",
        marketValueCents: 35000,
        externalId: "bolt",
      })
      .run();

    const matchRes = await getScanMatches(
      new Request("http://localhost/api/scan/matches?q=Lightning%20Bolt&category=mtg")
    );
    expect(matchRes.status).toBe(200);
    const matchJson = (await matchRes.json()) as { matches: Array<{ name: string }> };
    expect(matchJson.matches[0]?.name).toBe("Lightning Bolt");

    const badPre = await postPreprocess(
      new Request("http://localhost/api/scan/preprocess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: "bad" }),
      })
    );
    expect(badPre.status).toBe(400);
  });

  it("ranks reprint matches higher when year and cardNumber hints match", async () => {
    const { db, sqlite } = createDb(":memory:");
    activeDb = db;
    activeSqlite = sqlite;
    const now = Date.now();

    db.insert(catalogSets)
      .values([
        {
          id: "mtg:lea",
          category: "mtg",
          setCode: "lea",
          name: "Limited Edition Alpha",
          releaseYear: 1993,
          cardCount: 295,
          installed: true,
          updatedAt: now,
        },
        {
          id: "mtg:m11",
          category: "mtg",
          setCode: "m11",
          name: "Magic 2011",
          releaseYear: 2010,
          cardCount: 249,
          installed: true,
          updatedAt: now,
        },
      ])
      .run();

    db.insert(catalogCards)
      .values([
        {
          id: "mtg:bolt-lea",
          setId: "mtg:lea",
          category: "mtg",
          name: "Lightning Bolt",
          cardNumber: "161",
          year: 1993,
          rarity: "Common",
          finishOptions: '["nonfoil"]',
          imageUrl: "https://example.com/bolt-lea.jpg",
          marketValueCents: 35000,
          externalId: "bolt-lea",
        },
        {
          id: "mtg:bolt-m11",
          setId: "mtg:m11",
          category: "mtg",
          name: "Lightning Bolt",
          cardNumber: "149",
          year: 2010,
          rarity: "Common",
          finishOptions: '["nonfoil"]',
          imageUrl: "https://example.com/bolt-m11.jpg",
          marketValueCents: 200,
          externalId: "bolt-m11",
        },
      ])
      .run();

    const matchRes = await getScanMatches(
      new Request(
        "http://localhost/api/scan/matches?q=Lightning%20Bolt&category=mtg&year=2010&cardNumber=149"
      )
    );
    expect(matchRes.status).toBe(200);
    const matchJson = (await matchRes.json()) as {
      matches: Array<{ id: string; year: number | null; cardNumber: string }>;
    };
    expect(matchJson.matches[0]?.id).toBe("cat:mtg:bolt-m11");
    expect(matchJson.matches[0]?.year).toBe(2010);
    expect(matchJson.matches[0]?.cardNumber).toBe("149");
  });
});
