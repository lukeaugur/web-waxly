// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { McpTokensSection } from "../settings/McpTokensSection";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("McpTokensSection", () => {
  it("loads tokens, creates a new token, displays raw token once, and revokes", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/mcp/tokens" && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ tokens: [] }), { status: 200 });
      }
      if (url === "/api/mcp/tokens" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            token: {
              id: "t1",
              name: "Claude Desktop",
              tokenPrefix: "wx_123456789",
              scope: "read",
              lastUsedAt: null,
              createdAt: 1700000000000,
            },
            rawToken: "wx_1234567890abcdef",
          }),
          { status: 201 }
        );
      }
      if (url === "/api/mcp/tokens" && init?.method === "DELETE") {
        return new Response(JSON.stringify({ revoked: true }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<McpTokensSection />);

    await waitFor(() => {
      expect(screen.getByText(/No active MCP tokens yet/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Token Name/i), {
      target: { value: "Claude Desktop" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Token/i }));

    await waitFor(() => {
      expect(screen.getByText("wx_1234567890abcdef")).toBeInTheDocument();
    });
    expect(screen.getByText("Claude Desktop")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Revoke token Claude Desktop/i }));
    await waitFor(() => {
      expect(screen.queryByText("Claude Desktop")).not.toBeInTheDocument();
    });
  });
});
