# Configuration & API Keys

All user-configurable keys and preferences are managed on **`/settings`** and stored locally in SQLite (`app_settings`). Environment variables can also supply defaults.

## 1. Authentication & Database
| Variable | Where | Purpose |
|---|---|---|
| `BETTER_AUTH_SECRET` | `waxly` env | Better Auth session signing key (auto-generated into `/app/data/.auth-secret` in Docker if omitted). |
| `BETTER_AUTH_URL` | `waxly` env | Public base URL (e.g. `https://waxly.example.com`) for reverse proxies and Google OAuth callbacks. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `waxly` env | Optional Google OAuth 2.0 credentials for Sign in with Google. |
| `WAXLY_DB_PATH` | `waxly` env | Overrides SQLite path (default `data/waxly.db`). |

## 2. Pricing & Catalog Keys (`/settings`)
| Provider | Key / Env Var | Purpose |
|---|---|---|
| **Scryfall** | *(Built-in, no key)* | MTG card search, set checklists, images, and USD/foil pricing. |
| **Pokémon TCG** | *(Built-in, no key)* | Pokémon card search, set checklists, and market pricing. |
| **The Card API** | `THECARDAPI_API_KEY` | Live sold comps & median pricing across eBay, TCGplayer, and auctions. |
| **Custom Pricing Sidecar** | `CUSTOM_PRICING_API_URL` | Points Waxly to `waxly-pricer` (`http://waxly-pricer:4000/v1/market/sales` in Docker). |
| **JustTCG** | `JUSTTCG_API_KEY` | Condition-specific MTG & Pokémon market pricing. |
| **TradingCardAPI** | `TRADINGCARDAPI_API_KEY` | Sports card set directory & checklist imports (Baseball, Basketball, Football). |

## 3. Optional Vision AI Keys (`/settings`)
Local scanning (OCR + ZXing slab barcodes + CLIP visual matching) works completely offline with no API keys. Adding a Vision AI key unlocks **AI Vision Scan** + **AI Pre-Grade Condition Hints**:
- `GEMINI_API_KEY` (Google Gemini `gemini-2.5-flash`)
- `OPENAI_API_KEY` (`gpt-4o-mini`)

## 4. Preferences & Daily Sync
- **Preferred Marketplace Filter:** `All`, `eBay Only`, or `TCGplayer Only`.
- **Record Price Snapshot on Update:** Appends to `price_snapshots` whenever market value changes.
- **Daily Price Database Sync:** Runs every 24h in the background (or trigger manually via **Sync All Cards Now**, powered by the SQLite `/api/jobs` queue).
- **Net Liquidation Fee % & Shipping Cents:** Used for the **True Walk-Away Value** toggle on `/` and `/collection` (defaults: `13.25%` fee, `150` cents shipping).


## Authentication (Better Auth & Google Sign-In)
Waxly uses **Better Auth** backed by SQLite (`user`, `session`, `account`, `verification`) so all collections, cards, sales, settings, and snapshots are scoped to the authenticated user:
- **`BETTER_AUTH_SECRET`**: Random secret string used to sign session cookies (set in `.env.local` or Docker env for production).
- **`BETTER_AUTH_URL`**: Base URL of your Waxly instance (defaults to `http://localhost:3000`).
- **`GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`**: Optional Google OAuth credentials. Register `<BETTER_AUTH_URL>/api/auth/callback/google` as an authorized redirect URI in Google Cloud Console to enable **Continue with Google** on the login page.
- **Seeded Test User:** Running `pnpm db:seed` creates `test@waxly.local` (password `WaxlyTest123!`) and assigns the seeded sample cards and binders to it for local development and E2E testing.
