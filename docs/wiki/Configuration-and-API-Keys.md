# Configuration & API Keys

All user-configurable keys and preferences are managed on **`/settings`** and stored locally in SQLite (`app_settings`). Environment variables can also supply defaults.

## 1. Vault Security
| Variable | Where | Purpose |
|---|---|---|
| `WAXLY_ACCESS_TOKEN` | `waxly` env | Enables `/unlock` and API authentication across all routes except `/api/health`. |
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
