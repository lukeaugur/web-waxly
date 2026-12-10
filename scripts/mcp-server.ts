import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { asc } from "drizzle-orm";
import { getDb } from "../src/db";
import { user } from "../src/db/schema";
import type { McpTokenScope } from "../src/lib/mcpAuth";
import { createWaxlyMcpServer } from "../src/mcp/tools";

async function main() {
  const db = getDb();
  const envUserId = process.env.WAXLY_MCP_USER_ID?.trim();
  const resolvedUserId =
    envUserId ||
    db.select({ id: user.id }).from(user).orderBy(asc(user.createdAt)).get()?.id;

  if (!resolvedUserId) {
    console.error("No Waxly user found. Sign in once or set WAXLY_MCP_USER_ID.");
    process.exit(1);
  }

  const scope: McpTokenScope =
    process.env.WAXLY_MCP_SCOPE === "read" ? "read" : "write";

  const server = createWaxlyMcpServer(db, { userId: resolvedUserId, scope });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Waxly MCP stdio server failed:", err);
  process.exit(1);
});
