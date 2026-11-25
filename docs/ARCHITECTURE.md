# Waxly Architecture (`web-waxly`)

Waxly is a local-first trading card collection & portfolio tracker built on **Next.js 16 (App Router)**, **SQLite (`better-sqlite3` + Drizzle ORM)**, and an optional **companion pricing sidecar (`services/waxly-pricer`)**.

## High-Level System Map

```
Browser UI (Obsidian & Amber, Tailwind v4)
  ├── /              OverviewView (Portfolio KPIs, History Chart, Sell Signals, Hygiene, Digest)
  ├── /collection    CollectionView (Paginated Table, Bulk Actions, Detail Drawer, Sales Ledger)
  ├── /binders       BindersView (Binder Stats, SetCompletionPanel with Vault/Want/Comps actions)
  └── /settings      SettingsView (API Keys, Pricing Sidecar, SetCatalogManager, Backup/Restore)
        │
        ▼
Next.js App Router API (/api/*) + Zod Validation (src/lib/validation.ts)
  ├── SQLite (data/waxly.db via Drizzle ORM in src/db/)
  ├── Local Card Photos (data/uploads/ via /api/cards/[id]/photo)
  ├── Hybrid Scanner Pipeline
  │     ├── /api/scan/preprocess  -> sharp zone crop/upscale -> tesseract.js OCR + ZXing barcode
  │     ├── /api/scan/clip        -> @huggingface/transformers (Xenova/clip-vit-base-patch32)
  │     └── /api/scan/analyze     -> Optional Gemini/OpenAI Vision + Pre-Grade Condition Hints
  └── Catalog & Pricing Proxies
        ├── Scryfall (MTG), Pokémon TCG, Cert Lookup (PSA/BGS/CGC), TradingCardAPI
        └── TheCardAPI / Custom Sidecar (services/waxly-pricer:4000)
```

## Core Data Model (`src/db/schema.ts`)

| Table | Purpose |
|---|---|
| `collections` | Binders, vaults, and decks (`name`, `type`, `description`) |
| `cards` | Inventory rows (`category`, `status`, `condition`, `quantity`, integer `costBasisCents` / `marketValueCents`, JSON `attributes`, `priceLocked`) |
| `price_snapshots` | Append-only per-card market value history (`source`, `recordedAt`) |
| `sales` | Realized P&L ledger (`quantity`, `salePriceCents`, `feesCents`, `shippingCents`, `buyThesis`, `platform`) |
| `app_settings` | Key-value store for API keys, liquidation fee config, and tracked master sets |
| `catalog_sets` | Local set directory (`installed`, `isCustom`, `sourceUrl`, `lastSyncedAt`) |
| `catalog_cards` | Local card index per set (`name`, `cardNumber`, `imageUrl`, `marketValueCents`) |
| `catalog_card_embeddings` | Per-card CLIP vector embeddings (`cardId`, `modelId`, `embeddingJson`) for fast local visual matching |

## Key Invariants

1. **Integer Cents Only:** All money values (`costBasisCents`, `marketValueCents`, `salePriceCents`, `feesCents`, `shippingCents`) are stored and calculated in integer cents (`src/lib/portfolio.ts`).
2. **Owned vs. Non-Owned Statuses:** `NON_OWNED_STATUSES = ["sold", "wanted"]` and `isOwnedCardStatus()` (`src/lib/validation.ts`) ensure both `sold` (archived) and `wanted` (Want List) cards are excluded from owned portfolio totals, cost basis, binder stats, and set completion while remaining queryable and price-tracked.
3. **Zod + Transactions:** Every API route validates input with Zod (`src/lib/validation.ts`) and wraps multi-row writes (`bulk`, `sell`, `import/csv`, `backup` restore) in `db.transaction(...)`.
4. **Category Attributes:** Category-specific fields (`finish` for MTG/Pokémon; `player`, `team`, `parallel`, `isRookie`, `gradeCompany`, `gradeValue`, `certNumber` for Sports/Slabs; shared `imageUrl` and `buyThesis`) are constructed uniformly via `buildCardAttributes()`.

## Companion Pricing Sidecar (`services/waxly-pricer`)

A standalone Node/TypeScript HTTP service (`compose.yaml` service `waxly-pricer` on port `4000`) implementing `GET /v1/market/sales`, `GET /v1/market/history`, `GET /v1/catalog/sets`, and `GET /v1/catalog/checklist` with:
- Official **eBay Browse API** (+ optional Marketplace Insights)
- **Scryfall** & **TCGCSV** adapters
- Rate-limited **SportsCardsPro** web scrapers + SQLite caching
- Local **CSV Price Index** ingestion

See [PRICING_SIDECAR.md](file:///Users/luke.augur/git/web-waxly/docs/PRICING_SIDECAR.md) for the sidecar HTTP contract and adapter configuration.
