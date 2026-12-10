import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
import { user } from "@/db/schema";
import {
  authenticateMcpBearer,
  createMcpToken,
  hashMcpToken,
  listMcpTokens,
  revokeMcpToken,
} from "../mcpAuth";

describe("mcpAuth", () => {
  let db: WaxlyDb;
  let close: () => void;

  beforeEach(() => {
    const conn = createDb(":memory:");
    db = conn.db;
    close = () => conn.sqlite.close();

    const now = new Date();
    db.insert(user)
      .values([
        { id: "u1", name: "User 1", email: "u1@example.com", emailVerified: true, createdAt: now, updatedAt: now },
        { id: "u2", name: "User 2", email: "u2@example.com", emailVerified: true, createdAt: now, updatedAt: now },
      ])
      .run();
  });

  afterEach(() => {
    close();
  });

  it("creates hashed tokens, authenticates Bearer headers, and enforces userId on revoke", () => {
    const { token, rawToken } = createMcpToken(db, {
      userId: "u1",
      name: "Claude Desktop",
      scope: "read",
    });

    expect(rawToken.startsWith("wx_")).toBe(true);
    expect(token.tokenPrefix).toBe(rawToken.slice(0, 12));
    expect(hashMcpToken(rawToken)).not.toBe(rawToken);
    expect(listMcpTokens(db, "u1")).toHaveLength(1);
    expect(listMcpTokens(db, "u2")).toHaveLength(0);

    const validReq = new Request("http://localhost:3000/api/mcp", {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    const caller = authenticateMcpBearer(db, validReq);
    expect(caller).toEqual({
      tokenId: token.id,
      userId: "u1",
      scope: "read",
    });

    // Wrong user cannot revoke
    expect(revokeMcpToken(db, "u2", token.id)).toBe(false);
    expect(revokeMcpToken(db, "u1", token.id)).toBe(true);

    // Revoked token is rejected
    expect(authenticateMcpBearer(db, validReq)).toBeNull();
    expect(listMcpTokens(db, "u1")).toHaveLength(0);
  });

  it("rejects missing or malformed Bearer tokens", () => {
    expect(authenticateMcpBearer(db, new Request("http://localhost:3000/api/mcp"))).toBeNull();
    expect(
      authenticateMcpBearer(
        db,
        new Request("http://localhost:3000/api/mcp", {
          headers: { Authorization: "Basic abc123" },
        })
      )
    ).toBeNull();
    expect(
      authenticateMcpBearer(
        db,
        new Request("http://localhost:3000/api/mcp", {
          headers: { Authorization: "Bearer not_a_waxly_token" },
        })
      )
    ).toBeNull();
  });
});
