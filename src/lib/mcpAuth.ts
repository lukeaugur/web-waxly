import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { mcpTokens } from "@/db/schema";

export type McpTokenScope = "read" | "write";

export interface PublicMcpToken {
  id: string;
  name: string;
  tokenPrefix: string;
  scope: McpTokenScope;
  lastUsedAt: number | null;
  createdAt: number;
}

export interface AuthenticatedMcpCaller {
  tokenId: string;
  userId: string;
  scope: McpTokenScope;
}

export function hashMcpToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function generateMcpToken(): {
  rawToken: string;
  tokenPrefix: string;
  tokenHash: string;
} {
  const rawToken = `wx_${randomBytes(24).toString("hex")}`;
  return {
    rawToken,
    tokenPrefix: rawToken.slice(0, 12),
    tokenHash: hashMcpToken(rawToken),
  };
}

export function createMcpToken(
  db: WaxlyDb,
  input: { userId: string; name: string; scope: McpTokenScope }
): { token: PublicMcpToken; rawToken: string } {
  const now = Date.now();
  const id = randomUUID();
  const { rawToken, tokenPrefix, tokenHash } = generateMcpToken();

  db.insert(mcpTokens)
    .values({
      id,
      userId: input.userId,
      name: input.name.trim(),
      tokenPrefix,
      tokenHash,
      scope: input.scope,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: now,
    })
    .run();

  return {
    rawToken,
    token: {
      id,
      name: input.name.trim(),
      tokenPrefix,
      scope: input.scope,
      lastUsedAt: null,
      createdAt: now,
    },
  };
}

export function listMcpTokens(db: WaxlyDb, userId: string): PublicMcpToken[] {
  return db
    .select({
      id: mcpTokens.id,
      name: mcpTokens.name,
      tokenPrefix: mcpTokens.tokenPrefix,
      scope: mcpTokens.scope,
      lastUsedAt: mcpTokens.lastUsedAt,
      createdAt: mcpTokens.createdAt,
    })
    .from(mcpTokens)
    .where(and(eq(mcpTokens.userId, userId), isNull(mcpTokens.revokedAt)))
    .orderBy(desc(mcpTokens.createdAt))
    .all();
}

export function revokeMcpToken(db: WaxlyDb, userId: string, tokenId: string): boolean {
  const res = db
    .update(mcpTokens)
    .set({ revokedAt: Date.now() })
    .where(
      and(eq(mcpTokens.id, tokenId), eq(mcpTokens.userId, userId), isNull(mcpTokens.revokedAt))
    )
    .run();
  return res.changes > 0;
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

export function authenticateMcpBearer(
  db: WaxlyDb,
  request: Request
): AuthenticatedMcpCaller | null {
  const rawToken = extractBearerToken(request);
  if (!rawToken || !rawToken.startsWith("wx_")) {
    return null;
  }

  const tokenHash = hashMcpToken(rawToken);
  const row = db
    .select({
      id: mcpTokens.id,
      userId: mcpTokens.userId,
      scope: mcpTokens.scope,
      lastUsedAt: mcpTokens.lastUsedAt,
    })
    .from(mcpTokens)
    .where(and(eq(mcpTokens.tokenHash, tokenHash), isNull(mcpTokens.revokedAt)))
    .get();

  if (!row) return null;

  const LAST_USED_UPDATE_INTERVAL_MS = 60_000;
  const now = Date.now();
  // Throttle lastUsedAt writes to avoid SQLite write-lock contention on bursts of read-only MCP calls.
  if (!row.lastUsedAt || now - row.lastUsedAt >= LAST_USED_UPDATE_INTERVAL_MS) {
    db.update(mcpTokens).set({ lastUsedAt: now }).where(eq(mcpTokens.id, row.id)).run();
  }

  return {
    tokenId: row.id,
    userId: row.userId,
    scope: row.scope,
  };
}
