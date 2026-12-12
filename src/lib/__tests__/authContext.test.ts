import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const getSessionMock = vi.fn();

vi.mock("@/lib/betterAuth", () => ({
  getAuth: () => ({
    api: {
      getSession: getSessionMock,
    },
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    error: vi.fn(),
  },
}));

import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { logger } from "@/lib/logger";

describe("withAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when session is missing", async () => {
    getSessionMock.mockResolvedValueOnce(null);
    const handler = vi.fn();
    const wrapped = withAuth(handler, "api/test");

    const res = await wrapped(new Request("http://localhost/api/test"));
    expect(res.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes userId and route context args to the handler", async () => {
    getSessionMock.mockResolvedValueOnce({ user: { id: "user-123" } });
    const wrapped = withAuth(
      async (_req, userId, context: { params: Promise<{ id: string }> }) => {
        const { id } = await context.params;
        return NextResponse.json({ userId, id });
      },
      "api/test"
    );

    const res = await wrapped(new Request("http://localhost/api/test"), {
      params: Promise.resolve({ id: "card-9" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "user-123", id: "card-9" });
  });

  it("catches unhandled errors, logs them, and returns 500", async () => {
    getSessionMock.mockResolvedValueOnce({ user: { id: "user-123" } });
    const wrapped = withAuth(async () => {
      throw new Error("boom");
    }, "api/test");

    const res = await wrapped(new Request("http://localhost/api/test", { method: "POST" }));
    expect(res.status).toBe(500);
    expect(logger.error).toHaveBeenCalledWith("api/test", "POST failed", expect.any(Error));
  });

  it("parseValidatedBody returns 400 on invalid JSON or Zod failure and typed data on success", async () => {
    const schema = z.object({ name: z.string().min(2) });

    const badJson = await parseValidatedBody(
      new Request("http://localhost/api/test", { method: "POST", body: "not-json" }),
      schema
    );
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.response.status).toBe(400);

    const badSchema = await parseValidatedBody(
      new Request("http://localhost/api/test", {
        method: "POST",
        body: JSON.stringify({ name: "a" }),
      }),
      schema
    );
    expect(badSchema.ok).toBe(false);
    if (!badSchema.ok) expect(badSchema.response.status).toBe(400);

    const valid = await parseValidatedBody(
      new Request("http://localhost/api/test", {
        method: "POST",
        body: JSON.stringify({ name: "Sheoldred" }),
      }),
      schema
    );
    expect(valid).toEqual({ ok: true, data: { name: "Sheoldred" } });
  });
});
