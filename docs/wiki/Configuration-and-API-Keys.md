# Configuration & API Keys

All user-configurable keys and preferences are managed on **`/settings`** and stored locally in SQLite (`app_settings`). Environment variables can also supply defaults.

## 1. Authentication & Database
| Variable | Where | Purpose |
|---|---|---|
| `BETTER_AUTH_SECRET` | `waxly` env | Better Auth session signing key (auto-generated into `/app/data/.auth-secret` in Docker if omitted). |
| `BETTER_AUTH_URL` | `waxly` env | Public base URL (e.g. `https://waxly.example.com`) for reverse proxies and Google OAuth callbacks. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `waxly` env | Optional Google OAuth 2.0 credentials for Sign in with Google. |
| `WAXLY_DB_PATH` | `waxly` env | Overrides SQLite path (default `data/waxly.db`). |

## 2. Pricing & Catalog Keys (`/settings` → Pricing)
| Provider | Key / Env Var | Purpose |
|---|---|---|
| **Scryfall & TCGCSV** | *(Built-in, no key)* | MTG card search, set checklists, images, and multi-vendor USD/foil pricing. |
| **TCGdex & TCGCSV** | *(Built-in, no key)* | Pokémon card search, set checklists, and TCGplayer/Cardmarket pricing. |
| **130point, COMC & PSA APR** | *(Built-in, no key)* | Free Sports & Graded Slab comps (with `0.85×` COMC haircut & local fallbacks). |
| **JustTCG** | `JUSTTCG_API_KEY` | Optional free-tier condition-split MTG & Pokémon market pricing. |
| **The Card API** | `THECARDAPI_API_KEY` | Optional live sold comps & median pricing across eBay, TCGplayer, and auctions. |
| **CompSniper** | `COMPSNIPER_API_KEY` | Optional free-tier eBay sold & accepted Best Offer comps. |
| **GemRate** | `GEMRATE_API_KEY` | Optional cross-grader cert & population context. |
| **TradingCardAPI** | `TRADINGCARDAPI_API_KEY` | Optional sports card set directory & checklist imports. |

## 3. Optional Vision AI Keys (`/settings` → AI Scanner)
Local scanning (OCR + ZXing slab barcodes + CLIP visual matching) works completely offline with no API keys. Adding a Vision AI key in the **AI Scanner** tab unlocks **AI Vision Scan** across 8 providers (Gemini, OpenAI, Anthropic, xAI, OpenRouter, Groq, Mistral, Ollama).

## 4. Preferences & Daily Sync (`/settings` → Pricing)
- **Preferred Marketplace Filter:** `All`, `eBay Only`, or `TCGplayer Only`.
- **Record Price Snapshot on Update:** Appends change-only snapshots to `price_snapshots` (compacted from daily → weekly → monthly for 10-year scale).
- **Daily Price Database Sync:** Runs every 24h in the background (or trigger manually via **Sync All Cards Now**), plus automatic lookups on card Add & Edit when unlocked.


## Authentication (Better Auth & Google Sign-In)
Waxly uses **Better Auth** backed by SQLite (`user`, `session`, `account`, `verification`) so all collections, cards, sales, settings, and snapshots are scoped to the authenticated user:
- **`BETTER_AUTH_SECRET`**: Random secret string used to sign session cookies (set in `.env.local` or Docker env for production).
- **`BETTER_AUTH_URL`**: Base URL of your Waxly instance (defaults to `http://localhost:3000`).
- **`GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`**: Optional Google OAuth credentials. Register `<BETTER_AUTH_URL>/api/auth/callback/google` as an authorized redirect URI in Google Cloud Console to enable **Continue with Google** on the login page.
- **Seeded Test User:** Running `pnpm db:seed` creates `test@waxly.local` (password `WaxlyTest123!`) and assigns the seeded sample cards and binders to it for local development and E2E testing.
- **MCP / AI Access (`/settings` → MCP / AI):** Generate and revoke SHA-256 hashed `wx_...` Bearer tokens (`Read-Only` or `Read & Write`) to connect Claude, Gemini, ChatGPT, Cursor, or Antigravity via `/api/mcp`. See [[Vault MCP Server|MCP-Server]].
