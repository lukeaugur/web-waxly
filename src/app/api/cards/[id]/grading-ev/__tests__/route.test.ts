import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetRequestUserId,
  mockFetch130PointSoldCents,
  mockFetchPsaAprCents,
  mockCard,
} = vi.hoisted(() => ({
  mockGetRequestUserId: vi.fn(),
  mockFetch130PointSoldCents: vi.fn(),
  mockFetchPsaAprCents: vi.fn(),
  mockCard: {
    id: "card-1",
    userId: "user-1",
    category: "baseball",
    name: "Shohei Ohtani",
    setName: "Topps Chrome",
    cardNumber: "1",
    year: 2018,
    marketValueCents: 10000,
    attributes: "{}",
  },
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
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          get: () => mockCard,
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/pricing/sportsSources", () => ({
  fetch130PointSoldCents: mockFetch130PointSoldCents,
  fetchPsaAprCents: mockFetchPsaAprCents,
}));

import { clearGradeCompCache } from "@/lib/pricing/gradeComps";
import { GET } from "../route";

describe("GET /api/cards/[id]/grading-ev", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearGradeCompCache();
    mockGetRequestUserId.mockResolvedValue("user-1");
    mockFetch130PointSoldCents.mockImplementation(async (query: string) =>
      query.includes("PSA 10") ? [50000, 52000] : [20000, 22000]
    );
    mockFetchPsaAprCents.mockResolvedValue([]);
  });

  it("caches grade comp lookups across repeated requests", async () => {
    const firstRes = await GET(new Request("http://localhost/api/cards/card-1/grading-ev"), {
      params: Promise.resolve({ id: "card-1" }),
    });
    expect(firstRes.status).toBe(200);
    const firstJson = (await firstRes.json()) as {
      cached: boolean;
      psa9Cents: number;
      psa10Cents: number;
    };
    expect(firstJson.cached).toBe(false);
    expect(firstJson.psa9Cents).toBe(21000);
    expect(firstJson.psa10Cents).toBe(51000);
    expect(mockFetch130PointSoldCents).toHaveBeenCalledTimes(2);

    const secondRes = await GET(new Request("http://localhost/api/cards/card-1/grading-ev"), {
      params: Promise.resolve({ id: "card-1" }),
    });
    expect(secondRes.status).toBe(200);
    const secondJson = (await secondRes.json()) as { cached: boolean };
    expect(secondJson.cached).toBe(true);
    expect(mockFetch130PointSoldCents).toHaveBeenCalledTimes(2);
  });
});
