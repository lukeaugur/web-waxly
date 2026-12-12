"use client";

import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { McpTokenScope, PublicMcpToken } from "@/lib/mcpAuth";

let inflightTokensFetch: Promise<{ tokens?: PublicMcpToken[] }> | null = null;

function fetchMcpTokensOnce(): Promise<{ tokens?: PublicMcpToken[] }> {
  if (!inflightTokensFetch) {
    inflightTokensFetch = fetch("/api/mcp/tokens")
      .then(async (res) => {
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error || `Failed to load MCP tokens (HTTP ${res.status})`);
        }
        return (await res.json()) as { tokens?: PublicMcpToken[] };
      })
      .finally(() => {
        inflightTokensFetch = null;
      });
  }
  return inflightTokensFetch;
}

export function McpTokensSection() {
  const [tokens, setTokens] = useState<PublicMcpToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<McpTokenScope>("read");
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [newRawToken, setNewRawToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const endpointUrl = `${origin}/api/mcp`;

  useEffect(() => {
    let ignore = false;
    fetchMcpTokensOnce()
      .then((data) => {
        if (!ignore && Array.isArray(data?.tokens)) {
          setTokens(data.tokens);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load MCP tokens.");
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    setNewRawToken(null);
    try {
      const res = await fetch("/api/mcp/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), scope }),
      });
      const data = (await res.json()) as {
        token?: PublicMcpToken;
        rawToken?: string;
        error?: string;
      };
      if (!res.ok || !data.token || !data.rawToken) {
        setError(data.error || "Failed to create MCP token.");
        return;
      }
      setTokens((prev) => [data.token!, ...prev]);
      setNewRawToken(data.rawToken);
      setName("");
      setCopied(false);
    } catch {
      setError("Network error creating MCP token.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    setRevokingId(id);
    setError(null);
    try {
      const res = await fetch("/api/mcp/tokens", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        setError("Failed to revoke token.");
        return;
      }
      setTokens((prev) => prev.filter((t) => t.id !== id));
    } catch {
      setError("Network error revoking token.");
    } finally {
      setRevokingId(null);
    }
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  const clientConfigSnippet = JSON.stringify(
    {
      mcpServers: {
        waxly: {
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${newRawToken ?? "wx_YOUR_TOKEN_HERE"}`,
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="space-y-5">
      <Card className="py-5">
        <CardContent className="space-y-4 px-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                <KeyRound className="h-4 w-4 text-amber-500" />
                Vault MCP Access Tokens
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Connect Claude, Gemini, ChatGPT, Cursor, or Antigravity to your vault via{" "}
                <code className="rounded bg-muted px-1 py-0.5 text-[11px]">{endpointUrl}</code>.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1 space-y-1">
              <label htmlFor="mcp-token-name" className="text-xs font-medium text-foreground">
                Token Name
              </label>
              <Input
                id="mcp-token-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Claude Desktop"
                maxLength={80}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="mcp-token-scope" className="text-xs font-medium text-foreground">
                Permissions
              </label>
              <select
                id="mcp-token-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as McpTokenScope)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="read">Read-Only (Safe)</option>
                <option value="write">Read &amp; Write</option>
              </select>
            </div>
            <Button type="submit" disabled={creating || !name.trim()} className="gap-1.5">
              <Plus className="h-4 w-4" />
              {creating ? "Creating..." : "Create Token"}
            </Button>
          </form>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}

          {newRawToken && (
            <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5">
              <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                Copy your MCP token now — it will not be shown again.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 overflow-x-auto rounded bg-background/80 px-2.5 py-1.5 text-xs text-foreground">
                  {newRawToken}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopy(newRawToken)}
                  className="gap-1.5"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2 pt-1">
            {loading ? (
              <p className="text-xs text-muted-foreground">Loading tokens...</p>
            ) : tokens.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No active MCP tokens yet. Create one above to connect an AI client.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {tokens.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-foreground">{t.name}</span>
                        <Badge
                          variant="outline"
                          className={
                            t.scope === "write"
                              ? "border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                              : "text-[10px]"
                          }
                        >
                          {t.scope === "write" ? "Read & Write" : "Read-Only"}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <code>{t.tokenPrefix}…</code> ·{" "}
                        {t.lastUsedAt
                          ? `Last used ${new Date(t.lastUsedAt).toLocaleDateString()}`
                          : "Never used"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={revokingId === t.id}
                      onClick={() => void handleRevoke(t.id)}
                      aria-label={`Revoke token ${t.name}`}
                      className="text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="py-5">
        <CardContent className="space-y-3 px-5">
          <h3 className="text-sm font-semibold text-foreground">
            Quick Setup (Streamable HTTP)
          </h3>
          <ol className="list-inside list-decimal space-y-1 text-xs text-muted-foreground">
            <li>Create a token above (use <strong>Read-Only</strong> for safe analysis, or <strong>Read &amp; Write</strong> to log cards &amp; sales).</li>
            <li>Paste the JSON block below into your AI client&apos;s MCP settings (Claude, Cursor, Antigravity, or ChatGPT/Gemini connectors).</li>
            <li>Restart or reload your AI client and ask about your Waxly vault.</li>
          </ol>
          <pre className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-3 text-xs text-foreground">
            {clientConfigSnippet}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
