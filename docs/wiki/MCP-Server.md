# Vault MCP Server

Waxly includes a built-in **Model Context Protocol (MCP)** server powered by `@modelcontextprotocol/sdk` so AI assistants (Claude, Gemini, ChatGPT, Cursor, Antigravity) can query your vault, analyze portfolio risk/EV, build trade bundles, and optionally log cards or sales.

---

## Transport Options

| Mode | Endpoint / Command | Best For | Auth |
|---|---|---|---|
| **Streamable HTTP** | `POST/GET/DELETE /api/mcp` | Remote Docker/Unraid servers, web/desktop AI clients (Claude, ChatGPT, Gemini, Cursor) | Scoped Bearer token (`Authorization: Bearer wx_...`) |
| **Local `stdio`** | `pnpm mcp` (`tsx scripts/mcp-server.ts`) | Local desktop clients running on the same machine as `waxly.db` | Local OS process + `WAXLY_MCP_USER_ID` / `WAXLY_MCP_SCOPE` |

---

## 1. Streamable HTTP Setup (Recommended)

1. Sign in to Waxly and open **Configuration (`/settings`) → MCP / AI**.
2. Enter a **Token Name** (e.g. `Claude Desktop`), choose **Read-Only (Safe)** or **Read & Write**, and click **Create Token**.
3. Copy the generated `wx_...` token immediately (only its SHA-256 hash is stored in SQLite `mcp_tokens`).

### Client Configuration (`mcpServers`)

```json
{
  "mcpServers": {
    "waxly": {
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer wx_YOUR_TOKEN_HERE"
      }
    }
  }
}
```

> **Docker / Unraid / Remote HTTPS:** Replace `http://localhost:3000/api/mcp` with your reverse-proxied HTTPS URL (e.g. `https://waxly.example.com/api/mcp`). Always use HTTPS when exposing `/api/mcp` beyond `localhost`.

---

## 2. Local `stdio` Setup (Optional)

For local desktop clients on the same machine:

```json
{
  "mcpServers": {
    "waxly-local": {
      "command": "pnpm",
      "args": ["--dir", "/path/to/web-waxly", "mcp"],
      "env": {
        "WAXLY_DB_PATH": "/path/to/web-waxly/data/waxly.db",
        "WAXLY_MCP_SCOPE": "read"
      }
    }
  }
}
```

- `WAXLY_MCP_USER_ID` *(optional)*: Specific user ID to scope queries to; defaults to the first user in `waxly.db`.
- `WAXLY_MCP_SCOPE` *(optional)*: `"read"` or `"write"` (defaults to `"write"` for local stdio).

---

## Available Tools

### Read Tools (`read` & `write` tokens)
- `search_cards` — Full-text & filtered search (`q`, `category`, `condition`, `status`, `collectionId`, `sort`, `limit`, `offset`).
- `get_portfolio_summary` — Total market value, cost basis, unrealized P&L, ROI%, and category breakdown.
- `get_binders` — All binders/boxes/vaults with card counts and valuation stats.
- `get_vault_insights` — 30-day top movers (gainers & losers), sell signals, and vault hygiene report.
- `build_trade_bundle` — Selects a greedy bundle of `for_trade` cards approximating a target trade value (`targetCents`).
- `estimate_grading_ev` — Computes integer-cent Grading EV and break-even gem rate for a `cardId`.

### Write Tools (`write` tokens only)
- `upsert_card` — Adds a card or increments `quantity` on an existing matching card in the same binder & condition.
- `update_card` — Updates `status`, `condition`, `collectionId`, `quantity`, or `notes`.
- `log_sale` — Records a sale in `sales` and decrements card quantity (or marks `sold`).
