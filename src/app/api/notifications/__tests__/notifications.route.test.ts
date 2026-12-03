import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createDb } from "@/db";
import { cards, notifications } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";

const dbHolder = vi.hoisted(() => ({
  db: null as ReturnType<typeof createDb>["db"] | null,
}));

const mockState = vi.hoisted(() => ({
  userId: "waxly-test-user" as string | null,
}));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: () => dbHolder.db!,
  };
});

vi.mock("@/lib/betterAuth", () => ({
  getServerSession: async () => (mockState.userId ? { user: { id: mockState.userId } } : null),
  getAuth: () => ({
    api: {
      getSession: async () => (mockState.userId ? { user: { id: mockState.userId } } : null),
    },
  }),
}));

import { GET, PATCH } from "../route";
import { POST as REFRESH_POST } from "../refresh/route";

describe("/api/notifications", () => {
  beforeEach(() => {
    const { db } = createDb(":memory:");
    ensureTestUser(db);
    dbHolder.db = db;
    mockState.userId = TEST_USER_ID;
  });

  it("rejects unauthenticated requests with 401", async () => {
    mockState.userId = null;
    const res = await GET(new NextRequest("http://localhost/api/notifications"));
    expect(res.status).toBe(401);
  });

  it("refreshes, lists, filters, and updates notifications for authenticated user", async () => {
    const now = Date.now();
    dbHolder.db!
      .insert(cards)
      .values({
        id: "c1",
        userId: TEST_USER_ID,
        category: "mtg",
        name: "Mox Diamond",
        setName: "Stronghold",
        costBasisCents: 10_000,
        marketValueCents: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const refreshRes = await REFRESH_POST(
      new NextRequest("http://localhost/api/notifications/refresh", { method: "POST" })
    );
    expect(refreshRes.status).toBe(200);
    const refreshJson = (await refreshRes.json()) as {
      inserted: number;
      unreadCount: number;
      notifications: Array<{ id: string; cardId: string | null }>;
    };
    expect(refreshJson.inserted).toBeGreaterThanOrEqual(1);
    expect(refreshJson.unreadCount).toBeGreaterThanOrEqual(1);

    const listRes = await GET(new NextRequest("http://localhost/api/notifications?cardId=c1"));
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      notifications: Array<{ id: string; cardId: string | null }>;
    };
    expect(listJson.notifications.length).toBeGreaterThanOrEqual(1);
    expect(listJson.notifications.every((n) => n.cardId === "c1")).toBe(true);

    const patchRes = await PATCH(
      new NextRequest("http://localhost/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "read_all" }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as { unreadCount: number };
    expect(patchJson.unreadCount).toBe(0);

    const rows = dbHolder.db!.select().from(notifications).all();
    expect(rows.every((r) => r.readAt !== null)).toBe(true);
  });
});
