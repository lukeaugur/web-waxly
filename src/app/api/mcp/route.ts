import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { logger } from "@/lib/logger";
import { authenticateMcpBearer } from "@/lib/mcpAuth";
import { createWaxlyMcpServer } from "@/mcp/tools";

export const dynamic = "force-dynamic";

async function handleMcpRequest(request: Request): Promise<Response> {
  const db = getDb();
  const caller = authenticateMcpBearer(db, request);
  if (!caller) {
    return NextResponse.json(
      { error: "Valid MCP Bearer token required" },
      {
        status: 401,
        headers: { "WWW-Authenticate": 'Bearer realm="waxly-mcp"' },
      }
    );
  }

  try {
    const server = createWaxlyMcpServer(db, {
      userId: caller.userId,
      scope: caller.scope,
    });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    logger.error("api/mcp", `${request.method} failed`, error);
    return NextResponse.json({ error: "MCP request failed" }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}
