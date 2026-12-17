import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetRequestUserId, mockRunMissingImagesBackfill } = vi.hoisted(() => ({
  mockGetRequestUserId: vi.fn(),
  mockRunMissingImagesBackfill: vi.fn(),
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

vi.mock("@/db", () => ({
  getDb: () => ({}),
}));

vi.mock("@/lib/images/backfill", () => ({
  runMissingImagesBackfill: mockRunMissingImagesBackfill,
}));

import { POST } from "../route";

describe("POST /api/images/backfill", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetRequestUserId.mockResolvedValue("user-1");
    mockRunMissingImagesBackfill.mockResolvedValue({
      processed: 2,
      updated: 1,
      skipped: 1,
      remainingMissing: 0,
    });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetRequestUserId.mockResolvedValueOnce(null);
    const res = await POST(
      new Request("http://localhost/api/images/backfill", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(401);
  });

  it("returns 400 for invalid batchSize", async () => {
    const res = await POST(
      new Request("http://localhost/api/images/backfill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchSize: 500 }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("runs backfill scoped to userId and returns summary", async () => {
    const res = await POST(
      new Request("http://localhost/api/images/backfill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardIds: ["c1", "c2"], batchSize: 10 }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      summary: { processed: number; updated: number; skipped: number; remainingMissing: number };
    };
    expect(json.summary).toEqual({
      processed: 2,
      updated: 1,
      skipped: 1,
      remainingMissing: 0,
    });
    expect(mockRunMissingImagesBackfill).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: "user-1",
        cardIds: ["c1", "c2"],
        batchSize: 10,
      })
    );
  });
});
