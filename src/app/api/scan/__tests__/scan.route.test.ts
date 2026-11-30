import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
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
import { POST as postClip } from "../clip/route";
import { POST as postClipPreindex } from "../clip/preindex/route";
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

  it("validates CLIP match, CLIP preindex, and preprocess payloads", async () => {
    const { db, sqlite } = createDb(":memory:");
    activeDb = db;
    activeSqlite = sqlite;

    const badClip = await postClip(
      new Request("http://localhost/api/scan/clip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: "short" }),
      })
    );
    expect(badClip.status).toBe(400);

    // With empty installed catalog, returns 200 with matches: [] without loading ONNX model
    const emptyClip = await postClip(
      new Request("http://localhost/api/scan/clip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: "A".repeat(64), category: "mtg" }),
      })
    );
    expect(emptyClip.status).toBe(200);
    expect((await emptyClip.json()) as { matches: unknown[] }).toMatchObject({ matches: [] });

    const preindexRes = await postClipPreindex(
      new Request("http://localhost/api/scan/clip/preindex", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 10 }),
      })
    );
    expect(preindexRes.status).toBe(200);
    expect(await preindexRes.json()).toEqual({ indexed: 0, skipped: 0, remaining: 0 });

    const badPre = await postPreprocess(
      new Request("http://localhost/api/scan/preprocess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: "bad" }),
      })
    );
    expect(badPre.status).toBe(400);
  });
});
