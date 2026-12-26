import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockSyncSingleCardPrice = vi.fn();
const mockAll = vi.fn();

vi.mock("@/lib/authContext", () => ({
  withAuth:
    (handler: (req: NextRequest, userId: string) => Promise<Response>) =>
    (req: NextRequest) =>
      handler(req, "user-1"),
}));

vi.mock("@/lib/priceSync", () => ({
  syncSingleCardPrice: (...args: unknown[]) => mockSyncSingleCardPrice(...args),
}));

vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          all: () => mockAll(),
        }),
      }),
    }),
  }),
}));

describe("POST /api/cards/bulk sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts preserved sync results separately from errors", async () => {
    mockAll.mockReturnValue([{ id: "c1" }, { id: "c2" }, { id: "c3" }, { id: "c4" }]);
    mockSyncSingleCardPrice
      .mockResolvedValueOnce({ status: "updated" })
      .mockResolvedValueOnce({ status: "preserved" })
      .mockResolvedValueOnce({ status: "no_data" })
      .mockResolvedValueOnce({ status: "error" });

    const { POST } = await import("../route");
    const req = new NextRequest("http://localhost/api/cards/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync", cardIds: ["c1", "c2", "c3", "c4"] }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      updated: 1,
      preserved: 1,
      noData: 1,
      errors: 1,
    });
  });
});
