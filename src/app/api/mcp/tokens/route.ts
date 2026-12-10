import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { parseJsonRequest, withAuth } from "@/lib/authContext";
import { createMcpToken, listMcpTokens, revokeMcpToken } from "@/lib/mcpAuth";
import { createMcpTokenSchema, revokeMcpTokenSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  const tokens = listMcpTokens(db, userId);
  return NextResponse.json({ tokens });
}, "api/mcp/tokens");

export const POST = withAuth(async (request, userId) => {
  const bodyResult = await parseJsonRequest(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = createMcpTokenSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }

  const db = getDb();
  const { token, rawToken } = createMcpToken(db, {
    userId,
    name: parsed.data.name,
    scope: parsed.data.scope,
  });

  return NextResponse.json({ token, rawToken }, { status: 201 });
}, "api/mcp/tokens");

export const DELETE = withAuth(async (request, userId) => {
  const bodyResult = await parseJsonRequest(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = revokeMcpTokenSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: z.flattenError(parsed.error) },
      { status: 400 }
    );
  }

  const db = getDb();
  const revoked = revokeMcpToken(db, userId, parsed.data.id);
  if (!revoked) {
    return NextResponse.json({ error: "Token not found" }, { status: 404 });
  }
  return NextResponse.json({ revoked: true });
}, "api/mcp/tokens");
