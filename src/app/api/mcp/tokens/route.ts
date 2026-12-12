import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { createMcpToken, listMcpTokens, revokeMcpToken } from "@/lib/mcpAuth";
import { createMcpTokenSchema, revokeMcpTokenSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  const tokens = listMcpTokens(db, userId);
  return NextResponse.json({ tokens });
}, "api/mcp/tokens");

export const POST = withAuth(async (request, userId) => {
  const bodyResult = await parseValidatedBody(request, createMcpTokenSchema);
  if (!bodyResult.ok) return bodyResult.response;

  const db = getDb();
  const { token, rawToken } = createMcpToken(db, {
    userId,
    name: bodyResult.data.name,
    scope: bodyResult.data.scope,
  });

  return NextResponse.json({ token, rawToken }, { status: 201 });
}, "api/mcp/tokens");

export const DELETE = withAuth(async (request, userId) => {
  const bodyResult = await parseValidatedBody(request, revokeMcpTokenSchema);
  if (!bodyResult.ok) return bodyResult.response;

  const db = getDb();
  const revoked = revokeMcpToken(db, userId, bodyResult.data.id);
  if (!revoked) {
    return NextResponse.json({ error: "Token not found" }, { status: 404 });
  }
  return NextResponse.json({ revoked: true });
}, "api/mcp/tokens");
