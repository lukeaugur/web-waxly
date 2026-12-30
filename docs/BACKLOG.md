# Waxly Build Backlog

> Keep entries concise (`[ ]` todo, `[/]` in progress, `[x]` done).

## Phase 0: Foundation & Planning
- [x] Initialize repo with `.gitignore`, `README.md`, and `docs/` tracking structure
- [x] Complete architecture & V1 scope quiz
- [x] Record finalized stack & data model in `docs/DECISIONS.md`

## Phase 1: App Scaffold & Test Harness
- [x] Initialize Next.js (App Router, TypeScript, Tailwind CSS v4) with `pnpm`
- [x] Configure Drizzle ORM + local SQLite (`data/waxly.db`) + `drizzle-kit`
- [x] Configure Vitest + React Testing Library (unit & DB integration tests)
- [x] Configure Playwright (E2E browser tests)
- [x] Add `Dockerfile`, `compose.yaml`, and `.dockerignore` for portable containerization

## Phase 2: Core Data Model & Ingestion
- [x] Define schema: `collections`, `cards`, `price_snapshots`
- [x] Support MTG, Baseball, Basketball, Football via shared fields + Zod-validated `attributes`
- [x] Seed sample data across all 4 categories (`pnpm db:seed`)
- [x] Build portfolio valuation helpers & RFC-4180 CSV parser with unit tests

## Phase 3: V1 UI & Portfolio Dashboard
- [x] Portfolio & Value Dashboard + Collection table (`src/components/WaxlyDashboard.tsx`)
- [x] CRUD API routes (`/api/cards`, `/api/cards/[id]`, `/api/collections`, `/api/import/csv`)
- [x] Add/Edit Card modal & Bulk CSV Import UI
- [x] Search, category/condition filters, component tests, and Playwright E2E test

## Phase 4: Catalog Integration, Binders & CSV Export
- [x] Scryfall API proxy (`/api/catalog/scryfall`) & live MTG auto-fill in Add/Edit modal
- [x] Binder/Vault creation modal (`CollectionModal`) & binder filter dropdown
- [x] Filtered CSV export (`cardsToCsv` + Export CSV button) & category gain/loss breakdown
- [x] Drizzle SQLite migrations + `bootstrapLegacyDbIfNeeded` for pre-migration DBs, transactional CSV import, SQL-level `/api/cards` filtering, and `AGENTS.md` + `pnpm check` gate

## Phase 5: Comps, Webcam Scanner, Theme & Multi-Page UX
- [x] Obsidian/amber collector theme (`#09090b`, `amber-400`) & compact full-width holographic lizard banner (`public/waxly-banner.jpg` — *banner later removed in Post-Auth Cleanup*)
- [x] 1-click eBay Sold Comps lookup (`src/lib/comps.ts`) in table rows and Add/Edit modal
- [x] Hybrid Webcam Card Scanner (`WebcamScannerModal.tsx`, `/api/scan/analyze`) with local Tesseract OCR, ZXing slab barcode reader, and optional Vision AI (`GEMINI_API_KEY` / `OPENAI_API_KEY`)
- [x] Error-first file logger (`src/lib/logger.ts` -> `data/waxly.log`) & suppressed non-error browser/ZXing terminal logs
- [x] Multi-page App Router layout (`AppShell`): `/` (`OverviewView`), `/collection` (`CollectionView`), `/binders` (`BindersView`)

## Phase 6: Configuration, Automated Pricing & Analytics
- [x] Configuration page (`/settings`, `SettingsView`, `app_settings` SQLite table) for API keys (`The Card API`, `JustTCG`, `Gemini`, `OpenAI`) & lookup preferences
- [x] TheCardAPI live sold-comps pricing lookup (`/api/pricing/thecardapi`, `src/lib/thecardapi.ts`) with 1-click Median apply in Add/Edit modal
- [x] JustTCG condition-specific MTG pricing (`src/lib/justtcg.ts`) & Daily Price Database Sync (`src/lib/priceSync.ts`, `POST /api/pricing/sync`, `src/instrumentation.ts`) recording `price_snapshots`
- [x] Portfolio value history chart backed by `price_snapshots` (`src/lib/portfolioHistory.ts`, `GET /api/portfolio/history`, `PortfolioHistoryChart`)

## Phase 7: Card Visuals, Detail Drawer & Per-Card Price History
- [x] Card Detail Drawer / View with cached artwork or local card photos (`data/uploads/`, `/api/cards/[id]/photo`)
- [x] Per-card `price_snapshots` sparkline, sync status details, and quick actions (comps, re-sync via `POST /api/cards/[id]/sync`, edit)
- [x] Slab Cert Lookup (PSA / BGS / CGC) from scanned slab barcodes (`src/lib/certLookup.ts`, `GET /api/catalog/cert`)

## Phase 8: Collection Power Tools & Collector Workflows
- [x] Bulk selection & transactional actions in `/collection` (Move to Binder, Update Condition, Update Status, Sync Prices, Delete via `POST /api/cards/bulk`)
- [x] Realized Gains & Sales Ledger (`sales` table, `POST /api/cards/[id]/sell`, `GET /api/sales`, `DELETE /api/sales/[id]`, Realized P&L in Overview & Collection)
- [x] Card status tags (`Vaulted`, `For Trade`, `In Deck`, `Listed`) with filters in `/collection` and selector in `AddEditCardModal`

## Phase 9: Pokémon Support & Deeper Analytics
- [x] Pokémon TCG category + JustTCG/TheCardAPI pricing integration (`CATEGORIES`, `CATEGORY_LABELS`, `justtcg.ts`, `priceSync.ts`)
- [x] Analytics: Top Movers (30D gainers & losers) and Binder/Vault ROI breakdown (`src/lib/analytics.ts`, `OverviewView`)

## Phase 10: Data Safety, Portability & Quality-of-Life
- [x] One-click full-vault Backup & Restore (`.json` export + merge/replace restore via `src/lib/backup.ts`, `/api/backup`, `SettingsView`)
- [x] Expanded Playwright E2E coverage (`/settings`, `/binders`, `PortfolioHistoryChart` in `e2e/smoke.spec.ts`)
- [x] Batch Scan Mode in `WebcamScannerModal` (scan queue & target binder before committing to vault)

## Phase 11: Build Polish, CSV Parity & Error Logging
- [x] Silence Turbopack dynamic-fs tracing warning in `src/app/api/cards/[id]/photo/route.ts`
- [x] Align `playwright.config.ts` `webServer` with Next.js `output: "standalone"`
- [x] Add `status` (`vaulted`/`for_trade`/`in_deck`/`listed`) and `"pokémon"`/`"pkmn"` aliases to `src/lib/csv.ts`
- [x] Add consistent `logger.error` reporting across remaining API routes (`cards`, `cards/bulk`, `cards/[id]/sell`, `cards/[id]/photo`, `backup`, `import/csv`)

## Phase 12: Pokémon Catalog Auto-Fill & Large-Vault Scale
- [x] Pokémon TCG catalog lookup proxy (`/api/catalog/pokemon`, `src/lib/pokemonCatalog.ts`) & 1-click auto-fill in `AddEditCardModal` (name, set, #, year, artwork, price)
- [x] Pagination in `CollectionView` (25/50/100/All) & `limit`/`offset` support in `GET /api/cards`
- [x] Duplicate card detection / quantity merge prompt on manual add (`AddEditCardModal`) & CSV import (`src/lib/duplicates.ts`, `/api/import/csv`, `CsvImportModal`)

## Phase 13: Net Liquidation Value & Collector Intelligence
- [x] **Net-Proceeds / "True Walk-Away Value" Toggle:** Global/view toggle on `/` (`OverviewView`) and `/collection` (`CollectionView`) with configurable fee % and shipping cents in `/settings` (`src/lib/intelligence.ts`) *(Later removed in Phase 73)*
- [x] **Reprint / Banlist & Season-Peak Risk Alerts:** `evaluateCardRisk` flags MTG/Pokémon reprint risk and Sports Peak/In-Season/Off-Season windows in `/collection` & `CardDetailDrawer`
- [x] **Liquidity / Days-to-Sell Score:** `calculateLiquidityScore` badges cards as Liquid / Moderate / Illiquid using recent sold-listing velocity from TheCardAPI comps & `priceSync`

## Phase 14: Pricing Accuracy, Sell Signals & Arbitrage
- [x] **Outlier / Shill-Bid Comp Filter:** `filterOutlierCents` (IQR outlier filter + `tight`/`moderate`/`wide` confidence) in `src/lib/thecardapi.ts` & `AddEditCardModal`
- [x] **Price-Spike Sell Alerts ("Take Profit"):** `detectSellSignals` (`src/lib/sellSignals.ts`) surfacing `>=25%` 7D spikes and `>=2.0×` cost basis on `/` (`OverviewView`)
- [x] **Platform-Arbitrage Pricing Hint (eBay vs. TCGplayer):** `calculatePlatformArbitrage` comparing net payouts in `src/lib/thecardapi.ts` & `AddEditCardModal`

## Phase 15: Vault Hygiene & Trend Momentum
- [x] **Price-Trend Momentum Badge:** `calculateCardMomentum` (7D vs. 30D averages from `price_snapshots`) displayed in `CardDetailDrawer` and `/collection` (`src/lib/hygiene.ts`)
- [x] **Stale-Valuation & Zero-Basis Audit ("Vault Hygiene"):** `auditVaultHygiene` surfacing `$0` cost basis, `$0` market value, and `>30D` stale syncs on `/` (`OverviewView`)

## Phase 16: Collector Journal & Weekly Digest
- [x] **Buy/Sell Journal & Thesis Notes:** Structured buy-thesis tags (`Long-Term PC`, `Playoff Hold`, `Reserve List`, `Quick Flip`, `Deck / Play`) on cards & `sales.buy_thesis` (`0004_neat_terror.sql`) with Thesis ROI breakdown in `SalesLedgerPanel`
- [x] **Automated Weekly Vault Digest:** Dismissible "This Week in Your Vault" summary card on `/` showing 7D change, top gainer/loser, triggered sell signals, and stale cards (`src/lib/digest.ts`) *(Top-of-Overview `WeeklyDigestPanel` banner later moved to Notifications Center in Phase 69; `WeeklyDigestPanel.tsx` removed)*

## Phase 17: Price Ticker Banner & ATH Tracking
- [x] **Scrolling Price-Sync Ticker Banner:** Stock-ticker style marquee at the top of `layout.tsx` (`PriceTickerBanner`, `GET /api/portfolio/ticker`, top 10 gainers & top 10 losers of the day, pause-on-hover CSS animation, persists scroll state across routes)
- [x] **All-Time High (ATH) & "Off-Peak %" Indicator:** `calculateCardAth` (`src/lib/tickerAndAth.ts`) displaying `At ATH!` / `% from peak` in `CardDetailDrawer` and `/collection`

## Phase 18: Scalability, Security Guardrails & Custom CSV Mapping
- [x] **Scalable Snapshots & Batch Sync:** SQL-scoped ticker/ATH/30d queries (`src/lib/snapshots.ts`), `price_snapshots` time-series indexes + >90d weekly compaction (`0005_demonic_shiva.sql`), $O(S+D)$ `buildPortfolioHistory`, and stalest-first bounded batch sync (`src/lib/priceSync.ts`)
- [x] **Net-of-Fees Sales & Manual Price Lock:** `sales.fees_cents` / `sales.shipping_cents` and `cards.price_locked` (`0006_sloppy_sabra.sql`)
- [x] **Security, Auth & Edge Cases:** Magic-byte photo validation & orphan cleanup (`src/lib/photos.ts`), payload/row limits, `AbortSignal.timeout`, optional `WAXLY_ACCESS_TOKEN` auth (`src/proxy.ts`, `/api/auth`, `VaultAuthGate` — *legacy token gate later retired in favor of Better Auth*), and local feature telemetry (`src/lib/usageStats.ts`)
- [x] **Customizable CSV Import & Export:** Left-to-right both-sides dropdown mapping, alias normalization, and custom export column headers (`CsvImportModal`, `CsvExportModal`)

## Phase 19: Scale & UX Polish (In Progress)
- [x] **Materialized `portfolio_daily_snapshots` Table:** `portfolio_daily_snapshots` (`0007_small_bromley.sql`), one-time backfill + live SQL today-upsert (`getOrBackfillPortfolioHistory`), and scoped 45-day snapshot reads on `/` (eliminating full `price_snapshots` scans and keeping historical valuation immutable when quantities change)
- [x] **Saved CSV Mapping Presets:** Save/load/delete named import/export mapping templates in `app_settings` (`src/lib/csvPresets.ts`, `/api/import/csv/presets`, `CsvPresetBar` in `CsvImportModal` & `CsvExportModal`)
- [x] **Soft-Archive Sold-Out Cards:** Soft-archive sold-out cards (`quantity = 0`, `status = "sold"`) in `recordCardSale` & restore them in `undoCardSale` (`src/lib/sales.ts`) while hiding `sold` cards from active inventory/totals by default
- [x] **Server-Side Pagination in `CollectionView`:** `queryCardsPage` (`src/lib/cardsQuery.ts`) returning `{ cards, total }` from `GET /api/cards` & `/collection` RSC so `/collection` stays constant-memory at 5,000+ cards
- [x] **Playwright E2E Coverage Expansion:** Added E2E specs (`e2e/csv-mapping.spec.ts`, `e2e/sales-and-ticker.spec.ts`) covering Custom CSV Mapping, Net-of-Fees Soft-Archive Sales, and `/api/portfolio/ticker`
- [x] **Split Oversized View Components:** Extracted `WeeklyDigestPanel`, `SellSignalsPanel`, `VaultHygienePanel` from `OverviewView.tsx` and `CollectionPaginationBar` from `CollectionView.tsx`

## Phase 20: E2E Test Suite Expansion (Completed)
- [x] **Binders & Bulk Actions E2E:** Added `e2e/binders-and-bulk.spec.ts` covering binder creation, bulk card move, binder filtering, and cleanup
- [x] **Collection Filtering & Edit Persistence E2E:** Added `e2e/collection-filtering.spec.ts` covering search, status filtering, and card edit persistence across reload
- [x] **Settings Persistence E2E:** Added `e2e/settings-persistence.spec.ts` covering liquidation fee preference updates and reload persistence

## Phase 21: Set Completion, CollectionView Split & UX Audit (Completed)
- [x] **Set Completion Tracker:** Added `src/lib/setCompletion.ts`, `/api/sets` (`GET`/`POST`/`DELETE`), and `SetCompletionPanel.tsx` in `/binders` to track master sets, missing cards (with optional Scryfall/TCGdx checklist lookup), and estimated cost to complete
- [x] **Further Split `CollectionView.tsx`:** Extracted `CollectionToolbar.tsx` and `CollectionTable.tsx` from `CollectionView.tsx`
- [x] **Polish & UX/Performance Audit:** Verified zero `slate-*`/blue accents across `src/`, added `aria-current="page"` on `AppShell` nav links and `aria-pressed` on `CollectionToolbar` category filters

## Phase 22: Codebase Cleanup, Refactor & Logical Bug Fixes (Completed)
- [x] **CSV Merge Sold-Out Bug Fix:** Filtered `ne(cards.status, "sold")` in `/api/import/csv` duplicate-merge lookup so newly imported cards never silently merge into soft-archived `sold` rows
- [x] **Binders Active Inventory Filter:** Filtered `ne(cards.status, "sold")` in `src/app/binders/page.tsx` so sold-out cards are excluded from `BindersView` and `SetCompletionPanel`
- [x] **Bulk API Refactor:** Extracted shared `bulkUpdateCards` transaction helper in `src/app/api/cards/bulk/route.ts` to eliminate repeated `move`/`condition`/`status` update boilerplate

## Phase 23: Backup Completeness, Binders SQL Aggregation & Full-Vault Duplicate Check (Completed)
- [x] **Backup Non-Secret `app_settings`:** Included allowlisted `tracked_master_sets`, `csv_mapping_presets`, and fee/sync preferences in `VaultBackup` (`src/lib/backup.ts`) while excluding API keys and PIN hashes
- [x] **SQL Aggregation on `/binders`:** Replaced full-table card load in `src/app/binders/page.tsx` with `queryBinderStats` (`src/lib/bindersQuery.ts`) `GROUP BY collection_id` SQL aggregation and slim set-completion projection
- [x] **Duplicate Detection on Manual Entry:** Added `enableRemoteDuplicateCheck` in `AddEditCardModal.tsx` (wired in `CollectionView` & `OverviewView`) to detect duplicates across the full paginated vault via `/api/cards`

## Phase 24: Local Set Catalog & Reprint-Aware Autofill (Completed)
- [x] **Catalog Schema & Migration:** Added `catalog_sets` and `catalog_cards` SQLite tables (`src/db/schema.ts`, `drizzle/0008_confused_oracle.sql`) with `(category, setCode)` unique index and `(setId, name)` / `(setId, cardNumber)` indexes
- [x] **Set Catalog Engine & APIs:** Added `src/lib/setCatalog.ts`, `/api/catalog/sets` (`GET`/`POST`/`DELETE`), and `/api/catalog/sets/cards` (`GET`) supporting Scryfall (MTG `unique=prints`), TCGdx (Pokémon), and custom/Sports checklists
- [x] **Configuration UI & Modal Autofill:** Added `SetCatalogManager.tsx` in `/settings` (sync directories, install/update/uninstall sets, add custom/Sports sets) and set/reprint-aware autofill in `AddEditCardModal.tsx`
- [x] **Scryfall `User-Agent` Header Fix:** Shared `SCRYFALL_HEADERS` (`src/lib/scryfall.ts`) across `setCatalog.ts` and `/api/sets` so Scryfall `/sets` and `/cards/search` requests include the required `User-Agent` header (fixing `400 Bad Request`)

## Phase 25: Sports Auto-Cataloging & Live TheCardAPI Lookup (Completed)
- [x] **Learn-as-You-Go Auto-Cataloging:** Added `learnCardIntoCatalog` (`src/lib/setCatalog.ts`) wired into `POST /api/cards` and `POST /api/import/csv` so added/imported cards (including Sports) automatically populate `catalog_sets` & `catalog_cards` without duplicates
- [x] **Live Sports Catalog Lookup:** Extended `CatalogSearchBox.tsx` (`AddEditCardModal.tsx`) to support `baseball`, `basketball`, and `football` via `/api/pricing/thecardapi`, parsing year/card # from recent comps and autofilling card fields

## Phase 26: Trading Card API Sports Set Directory & Checklists (Completed)
- [x] **Settings & Test Endpoint:** Added `tradingcardapi_api_key` (`TRADINGCARDAPI_API_KEY`) to `validation.ts`, `settings.ts`, `/api/settings/test` (`provider: "tradingcardapi"`), and `SettingsView.tsx`
- [x] **Trading Card API Client & Set Catalog Wiring:** Added `src/lib/tradingcardapi.ts` (`fetchTradingCardApiSets`, `fetchTradingCardApiChecklist`, `testTradingCardApiConnection`) and wired into `setCatalog.ts`, `/api/catalog/sets`, `/api/sets`, and `SetCatalogManager.tsx` for Baseball, Basketball, and Football sets

## Phase 27: Custom Pricing Sidecar Override & Sidecar Spec (Completed — *Retired in Phase 73*)
- [x] **Custom Pricing Sidecar URL:** Added `custom_pricing_api_url` (`CUSTOM_PRICING_API_URL`) across `validation.ts`, `settings.ts`, `backup.ts`, `thecardapi.ts`, `priceSync.ts`, `/api/pricing/thecardapi`, `/api/settings/test`, and `SettingsView.tsx` *(Retired in Phase 73)*
- [x] **Companion Sidecar Documentation:** Documented HTTP JSON contract, Docker Compose side-by-side setup, and recommended adapters in `docs/PRICING_SIDECAR.md` *(Removed in Phase 73)*

## Phase 28: Companion Pricing Sidecar (`services/waxly-pricer`) (Completed — *Retired in Phase 73*)
- [x] **Standalone Sidecar Service:** Scaffolded `services/waxly-pricer/` (`package.json`, `tsconfig.json`, `Dockerfile`, `node:http` server) with zero coupling to root `src/` for easy future `git subtree split` *(Retired & removed in Phase 73)*
- [x] **SQLite Cache, CSV Indexer & Adapters:** Built `openPricerDb`, `parseCardQuery`/`isNoiseListing`, `importPriceCsv`/`queryCsvPriceIndex`, `fetchEbayComps` (official eBay Browse API), and `fetchScryfallComps` with Vitest coverage (`services/waxly-pricer/src/__tests__/pricer.test.ts`) *(Sidecar removed; TCGCSV & web comp logic folded into Next.js `src/lib/pricing/` in Phase 73)*
- [x] **Docker Compose Wiring:** Added `waxly-pricer` service and `CUSTOM_PRICING_API_URL=http://waxly-pricer:4000/v1/market/sales` in `compose.yaml` *(Removed in Phase 73)*

## Phase 29: `waxly-pricer` Web Scrapers for Pricing & Checklists (Completed — *Retired in Phase 73*)
- [x] **Rate-Limited Pricing Scraper:** Added `cheerio`-based `webComps.ts` (`parseSportsCardsProSearchHtml`, `fetchSportsCardsProComps`) with per-host rate limiting (`rateLimit.ts`), noise filtering, and graceful bot-gate fallback wired into `pricer.ts` *(Sidecar removed in Phase 73)*
- [x] **Checklist Scraper & Cache:** Added `webChecklists.ts` (`parseChecklistHtml`, `fetchSetChecklistFromUrl`) with SQLite `checklist_cache` (7-day TTL) and `GET /v1/catalog/checklist?url=...` in `server.ts` *(Sidecar removed in Phase 73)*

## Phase 30: Pricer Set Search & Checklist URL Import Bridge (Completed — *Retired in Phase 73*)
- [x] **`waxly-pricer` Set Search:** Added `parseSportsCardsProSetsHtml` / `searchSetsFromSportsCardsPro` (`webChecklists.ts`) and `GET /v1/catalog/sets?q=...` in `server.ts` *(Sidecar removed in Phase 73)*
- [x] **Persistent `source_url` & Re-sync:** Added `source_url` column to `catalog_sets` (`src/db/schema.ts`, `drizzle/0009_wide_fat_cobra.sql`), `importCatalogSetFromPricerUrl`, and `sourceUrl` Re-sync support in `setCatalog.ts` & `/api/catalog/sets` *(Pricer URL import removed in Phase 73)*
- [x] **Settings UI:** Added **Import Set via Pricer** (search sets or paste checklist URL) in `SetCatalogManager.tsx` (`PricerSetImportForm.tsx` — *Removed in Phase 73*)

## Phase 31: Parallel/Grade Querying, Observation History & TCGCSV Adapter (Completed)
- [x] **Parallel & Grade-Aware Queries:** Updated `buildTheCardApiQuery` (`src/lib/thecardapi.ts`, `priceSync.ts`, `AddEditCardModal.tsx`) to include `parallel` and `gradeCompany`/`gradeValue`, plus `filterSalesByGrade` bucketing in `waxly-pricer`
- [x] **Append-Only Observation Log:** Added `price_observations` table in `services/waxly-pricer/src/db.ts` and `GET /v1/market/history` endpoint in `server.ts`
- [x] **Free `TCGCSV` Adapter:** Added `services/waxly-pricer/src/adapters/tcgcsv.ts` (`fetchTcgCsvComps`) for free daily TCGplayer Pokémon/MTG market pricing

## Phase 32: `sharp` OCR Preprocessing & eBay Modern REST Enhancements (Completed)
- [x] **`sharp` OCR Preprocessing:** Added `src/lib/ocrPreprocess.ts` and `POST /api/scan/preprocess` (wired into `WebcamScannerModal.tsx`) to grayscale, normalize, sharpen, and 2x-upscale title & `#cardNumber` zones before `tesseract.js` OCR
- [x] **eBay Modern REST Enhancements (`waxly-pricer`):** Added `image_url` (`item.image.imageUrl`) passthrough to `AddEditCardModal`, trading-card `category_ids` (`212,183454`) filtering, and optional Marketplace Insights (`EBAY_INSIGHTS_ENABLED=true`) sold-comp support in `services/waxly-pricer/src/adapters/ebay.ts`

## Phase 33: Want List Status & Master Set Missing Card Actions (Completed)
- [x] **Want List / Watchlist Card Status:** Added `wanted` status (`src/db/schema.ts`, `src/lib/validation.ts`) excluded from owned portfolio totals, cost basis, binder stats, and set completion (like `sold`), while remaining eligible for live price tracking and `status=wanted` filtering
- [x] **Master Set Missing Card Actions:** Added quick **Vault**, **Want** (pre-filled `AddEditCardModal`), and **Comps** (`getEbaySoldUrl`) actions on missing checklist items in `SetCompletionPanel.tsx`

## Phase 34: AI Pre-Grade Condition Hints & Batch Scan Staging Tray (Completed)
- [x] **AI Pre-Grade Condition Hints:** Extended `/api/scan/analyze` (`aiCardResponseSchema`) and `ScannedCardDraft.preGrade` (`src/lib/scanner.ts`) with optional centering/corners/edges/surface/estimatedGrade hints surfaced in `AddEditCardModal.tsx` and `BatchScanStagingTray.tsx`
- [x] **Batch Multi-Image Scan Queue & Staging Tray:** Added multi-photo upload (`Upload Photos (Batch)`) in `WebcamScannerModal.tsx` for sequential Vision AI / `sharp` + Tesseract OCR scanning, paired with `BatchScanStagingTray.tsx` for inline review/editing and bulk `/api/cards` commit

## Phase 35: Local CLIP Visual Card Matching (`@huggingface/transformers`) (Completed — *Removed in Phase 70*)
- [x] **CLIP Visual Card Matching:** Added `src/lib/clipMatcher.ts` (`Xenova/clip-vit-base-patch32` CPU ONNX embeddings with SQLite caching in `app_settings`), `POST /api/scan/clip`, and **Visual Match (CLIP)** in `WebcamScannerModal.tsx` for local artwork matching against installed `catalog_cards` thumbnails *(Removed in Phase 70)*

## Phase 36: Codebase Refactoring, Deduplication & Documentation (Completed)
- [x] **Shared Status & Attribute Helpers:** Added `NON_OWNED_STATUSES`, `isOwnedCardStatus()`, and `buildCardAttributes()` in `src/lib/validation.ts`, replacing duplicated `"sold"`/`"wanted"` filters and category attribute builders across `page.tsx`, `binders/page.tsx`, `import/csv/route.ts`, `cardsQuery.ts`, `bindersQuery.ts`, `setCompletion.ts`, `BindersView.tsx`, `CollectionView.tsx`, `AddEditCardModal.tsx`, and `WebcamScannerModal.tsx`
- [x] **Documentation Alignment:** Updated `README.md` and created `docs/ARCHITECTURE.md` covering the full App Router, SQLite/Drizzle schema, Hybrid Scanner/CLIP pipeline, and `waxly-pricer` sidecar architecture

## Phase 37: UI Component Decomposition (Completed)
- [x] **Decompose Oversized UI Components:** Extracted `SecretKeyInput`, `PricingPreferencesSection`, `FeatureUsageSection`, and `VisionAiKeysCard` from `SettingsView.tsx`; `TheCardApiLookupPanel` and `PreGradeHintBanner` from `AddEditCardModal.tsx`; and `CardPriceSparkline` and `CardSaleForm` from `CardDetailDrawer.tsx`

## Phase 38: CLIP Embeddings Table, Unified Workspace Check & Native ONNX Config (Completed)
- [x] **Dedicated CLIP Embeddings Table & Pre-Indexing:** Added `catalog_card_embeddings` table (`src/db/schema.ts`, `drizzle/0010_clear_newton_destine.sql`), updated `src/lib/clipMatcher.ts` (`preindexInstalledCatalogEmbeddings`), and added `POST /api/scan/clip/preindex`
- [x] **Unified Workspace Test Gate (`waxly-pricer`):** Updated root `pnpm check` to run `pnpm --dir services/waxly-pricer check` (`typecheck` + `vitest run`)
- [x] **Approve `onnxruntime-node` Native Builds:** Added `pnpm.onlyBuiltDependencies` (`better-sqlite3`, `onnxruntime-node`, `sharp`) in `package.json`

## Phase 39: API Route, Sidecar HTTP, Component & E2E Test Expansion (Completed)
- [x] **API Route Integration Tests:** Added `src/app/api/cards/__tests__/cards.route.test.ts`, `src/app/api/auth/__tests__/authAndBackup.route.test.ts`, and `src/app/api/scan/__tests__/scan.route.test.ts`
- [x] **Sidecar HTTP & Helper Tests (`waxly-pricer`):** Extracted `createPricerServer` in `services/waxly-pricer/src/server.ts` and added `server.test.ts` & `queryParser.test.ts`
- [x] **Standalone UI Component Tests:** Added `VaultAuthGate.test.tsx`, `SellSignalsPanel.test.tsx`, `VaultHygienePanel.test.tsx`, `BulkActionsBar.test.tsx`, `PreGradeHintBanner.test.tsx`, and `TheCardApiLookupPanel.test.tsx`
- [x] **Playwright E2E Coverage:** Added `e2e/want-list-and-sets.spec.ts` and `e2e/batch-scanner.spec.ts`

## Phase 40: Performance, Batch OCR Reuse & Docker Native Runtime (Completed)
- [x] **Batch OCR Worker Reuse:** Reused a single `tesseract.js` worker across `handleBatchFiles` in `WebcamScannerModal.tsx` instead of spawning/terminating per photo
- [x] **CLIP `Float32Array` Cache & Pre-Index Wiring:** Added per-DB `WeakMap` `Float32Array` caching + 4-way concurrent pre-indexing in `clipMatcher.ts`, and wired **Pre-Index CLIP Visuals** in `SetCatalogManager.tsx`
- [x] **Bounded Concurrency in `priceSync.ts`:** Deduplicated unique card queries and ran `fetchCardMarketPriceCents` with 4-way concurrency
- [x] **Scoped `/collection` Snapshots & `bookworm-slim` Dockerfile:** Scoped `getRecentSnapshotsDays` in `collection/page.tsx` to displayed card IDs, switched `Dockerfile` to `node:24-bookworm-slim` for native `onnxruntime-node` glibc support, and persisted `HF_HOME=/app/data/hf-cache`

## Phase 41: SQLite FTS5 Search & Binary `BLOB` CLIP Embeddings (Completed)
- [x] **SQLite FTS5 Search:** Added `src/db/fts.ts` (`cards_fts` virtual table, `INSERT`/`UPDATE`/`DELETE` triggers, backfill, `buildFts5MatchQuery`) wired into `createDb()` and `src/lib/cardsQuery.ts`
- [x] **Binary `BLOB` CLIP Embeddings:** Added `embeddingBlob` (`drizzle/0011_military_madame_hydra.sql`) to `catalog_card_embeddings` and updated `src/lib/clipMatcher.ts` to store/read zero-parse `Float32Array` buffers

## Phase 42: SQL-First Portfolio KPIs & Shared Workspace Contracts (Completed)
- [x] **SQL-First Portfolio KPIs:** Added `queryPortfolioSummarySql()` (`src/lib/portfolioQuery.ts`) wired into `src/app/page.tsx` & `OverviewView.tsx`
- [x] **Shared Workspace Contracts:** Added `pnpm-workspace.yaml` and `packages/contracts` (`@waxly/contracts`), imported by `src/lib/thecardapi.ts`

## Phase 43: SQLite Background Job Queue (Completed)
- [x] **Background Job Queue:** Added `jobs` table (`src/db/schema.ts`), `src/lib/jobQueue.ts`, `GET`/`POST /api/jobs` (`202 Accepted`), and `runBackgroundJob()` polling (`src/lib/pollJob.ts`) wired into `SettingsView.tsx` & `SetCatalogManager.tsx`

## Phase 44: Dependabot & GitHub CI Automation (Completed)
- [x] **Resolved 8 Dependabot Alerts:** Upgraded `vitest` to `5.1.1` in `services/waxly-pricer` and added `minimatch >=11.0.1` / `esbuild >=0.25.0` overrides in `pnpm-workspace.yaml` (`0` vulnerabilities via `pnpm audit`)
- [x] **Configured Dependabot & CI:** Added `.github/dependabot.yml` (grouped weekly updates for `/`, `/services/waxly-pricer`, Dockerfiles, and GitHub Actions) and `.github/workflows/ci.yml` (`pnpm check` + `pnpm build`)

## Phase 45: GitHub Wiki & Automated Docs Sync (Completed)
- [x] **Wiki Source of Truth (`docs/wiki/`):** Created 8 Wiki pages (`Home.md`, `_Sidebar.md`, `Installation-and-Docker.md`, `Configuration-and-API-Keys.md`, `Card-Scanner-and-CLIP.md`, `Pricing-Sidecar-waxly-pricer.md`, `CSV-Import-and-Backup.md`, `Architecture-and-Development.md`) and linked from `README.md`
- [x] **Automated Wiki Sync:** Added `.github/workflows/sync-wiki.yml` (`contents: write`, `persist-credentials: false`) to mirror `docs/wiki/*.md` to `web-waxly.wiki.git` on `main` pushes

## Tooling & MCP Integrations
- [x] **shadcn/ui MCP Plugin:** Added workspace plugin at `.agents/plugins/shadcn/` (`plugin.json`, `mcp_config.json`) exposing the `shadcn` MCP server (`npx -y shadcn@latest mcp`)
- [x] Initialized `components.json` (`shadcn@latest init`), `src/lib/utils.ts`, `src/components/ui/` primitives, and Obsidian & Amber CSS variables in `src/app/globals.css`
- [x] **shadcn/ui Redesign & Dual Theme:** Removed the legacy lizard header banner in `AppShell.tsx`, standardized controls/cards/tables across `OverviewView`, `CollectionView`, `CollectionToolbar`, `CollectionTable`, `CollectionPaginationBar`, `BindersView`, `SettingsView`, and `PriceTickerBanner`, and added `ThemeProvider` + `ThemeToggle` (Dark Mode default, Light Mode toggle)
- [x] **Better Auth & User Context:** Added Better Auth (`src/lib/betterAuth.ts`, `src/lib/authClient.ts`, `/api/auth/[...all]`), Drizzle auth tables (`user`, `session`, `account`, `verification`) + `userId` scoping (`drizzle/0013_nostalgic_jazinda.sql`), Google OAuth + Email/Password login (`LoginView` on `/` when unauthenticated and `/login`), Sign Out in `AppShell`, `401` user-scoped API guards, and seeded test user (`test@waxly.local`) in `src/db/seed.ts`
- [x] **Post-Auth Cleanup:** Removed legacy `public/waxly-banner.jpg`, updated `src/proxy.ts`, scoped `settings.ts`/`usageStats.ts` and remaining utility routes to `userId`, converted secondary modals/panels to theme-aware tokens, updated Playwright E2E (`e2e/auth.setup.ts`), and synced `docs/wiki/`
- [x] **Sidebar Shell, Data & Sync (`/data`), & Tabbed Layout:** Redesigned `AppShell.tsx` with a persistent left sidebar and slim top bar, created `/data` (`DataSyncView.tsx`) for CSV Import/Export, Vault Backup, and Set Catalogs, reorganized `OverviewView.tsx` into an 8/4 chart+category split and tabbed insights, and split `SettingsView.tsx` into `API Keys & AI`, `Pricing & Fees`, and `Usage` tabs
- [x] **Security, Light Mode, & Component Cleanup:** Added `getRequestUserId` guards to `/api/cards/[id]/photo`, `/api/catalog/*`, and `/api/scan/*`, scoped `setCompletion`, `csvPresets`, `portfolioHistory`, and `jobQueue` to `userId`, retired legacy `WAXLY_ACCESS_TOKEN` gate (`VaultAuthGate`, `/unlock`, `/api/auth/route.ts`, `proxy.ts`), fixed Light Mode `text-white` / badge contrast across 28 components, and extracted `ApiKeysSection.tsx` from `SettingsView.tsx`

## Phase 50: Performance, Dynamic Imports & SQLite Indexes (Completed)
- [x] **Dynamic Imports for Heavy Modals:** Code-split `AddEditCardModal`, `WebcamScannerModal`, and `CardDetailDrawer` via `next/dynamic(..., { ssr: false })` in `AppShell`, `OverviewView`, and `CollectionView`
- [x] **Compound SQLite Indexes & Scoped Snapshots:** Add `(user_id, status, updated_at)` and `(user_id, category)` indexes on `cards` (`drizzle/0014_good_madame_hydra.sql`) and scope `getRecentSnapshotsDays` in `src/app/page.tsx` to the user's card IDs
- [x] **Lazy Image Loading:** Add `loading="lazy"` and `decoding="async"` on card thumbnails and previews

## Phase 51: API Auth Consolidation, Route Boundaries & Abortable Fetch (Completed)
- [x] **Centralized `withAuth` Route Wrapper:** Consolidated repeated `getRequestUserId` + `401` + error handling in `src/lib/authContext.ts` (`src/lib/__tests__/authContext.test.ts`) and adopted across core API routes (`collections`, `collections/[id]`, `sales`, `sales/[id]`, `jobs`, `portfolio/history`, `portfolio/ticker`, `import/csv/presets`, `settings`, `backup`)
- [x] **App Router `loading.tsx` & `error.tsx`:** Added `RouteLoadingSkeleton.tsx` & `RouteErrorBoundary.tsx` (`RouteBoundaries.test.tsx`) wired to `loading.tsx`/`error.tsx` for `/`, `/collection`, `/binders`, `/data`, and `/settings`
- [x] **Abortable Client Fetch:** Added `AbortController` cancellation for rapid search/filter requests in `CollectionView.tsx` and `CatalogSearchBox.tsx`

## Phase 52: Oversized Component Decomposition & Schema Hardening (Completed)
- [x] **Decompose Oversized Components:** Extracted `PortfolioKpiGrid.tsx` & `PortfolioInsightsTabs.tsx` from `OverviewView.tsx`, `PricerSetImportForm.tsx` & `CustomSetForm.tsx` from `SetCatalogManager.tsx`, `CardAttributesSection.tsx` & `CardPriceSyncBadge.tsx` from `AddEditCardModal.tsx`, and `ScannerActionBar.tsx` from `WebcamScannerModal.tsx`
- [x] **Enforce `NOT NULL` `userId` Columns:** Tightened `collections.userId`, `cards.userId`, `sales.userId`, and `jobs.userId` to `.notNull()` (`drizzle/0015_lively_exiles.sql` with `WHERE user_id IS NULL` pre-cleanup) and updated test fixtures to `TEST_USER_ID`

## Phase 53: Multi-User Isolation, Full `withAuth` Adoption & Test Performance (Completed)
- [x] **Multi-User `backup` & `priceSync` Isolation:** Scoped `exportVaultBackup` and `restoreVaultBackup(..., "replace", userId)` in `src/lib/backup.ts` to `userId`, and scoped `runDailyPriceSync` & `syncSingleCardPrice` in `src/lib/priceSync.ts` (plus `/api/pricing/sync`, `/api/jobs`, `/api/cards/[id]/sync`, `/api/cards/bulk`) to `userId`
- [x] **100% `withAuth` API Route Adoption:** Migrated all remaining protected API routes (`cards`, `cards/[id]`, `cards/[id]/photo`, `cards/[id]/sell`, `cards/[id]/sync`, `cards/bulk`, `catalog/*`, `pricing/*`, `scan/*`, `sets`, `settings/test`, `import/csv`) to `withAuth`
- [x] **Scanner Hook, `useCallback` & Vitest Split:** Extracted `useWebcamStream.ts` from `WebcamScannerModal.tsx`, memoized `buildCardsQueryUrl` with `useCallback` in `CollectionView.tsx` (removing `react-hooks/exhaustive-deps` suppression), and split `vitest.config.mts` into `node` (`*.test.ts`) and `jsdom` (`*.test.tsx`) projects

## Phase 54: GitHub Security & Dependency Alignment (Completed)
- [x] **CodeQL Alert #5 (`js/request-forgery` SSRF Fix):** Hardened `validateChecklistUrl` and `fetchSetChecklistFromUrl` in `services/waxly-pricer/src/adapters/webChecklists.ts` using `Map`-backed origin allowlists, credential/port/path-traversal guards, `redirect: "error"`, and unit tests in `scrapers.test.ts`
- [x] **Dependabot Updates:** Merged Dependabot PRs #12 (`node:26-bookworm-slim`), #15 (`@types/better-sqlite3`), and #17 (`dev-dependencies`), and aligned `lucide-react` (`^1.82.0`), `@types/node` (`^26.6.11`), and `vitest` (`^5.1.2`) across `/` and `/services/waxly-pricer`

## Phase 55: Unraid & Docker App Store Compatibility (Completed)
- [x] **Dynamic Unraid Ports & Persistent Auth Secret:** Updated `src/lib/betterAuth.ts` (`resolveTrustedOrigins` accepting same-host `Host`/`X-Forwarded-Host` + `BETTER_AUTH_TRUSTED_ORIGINS`, `resolveAuthSecret` auto-persisting `/app/data/.auth-secret`, `trustedProxyHeaders`) with unit tests in `betterAuth.test.ts`
- [x] **Unraid `PUID`/`PGID` & `HEALTHCHECK`:** Added `docker-entrypoint.sh` (`gosu` privilege drop + `/app/data` ownership), `HEALTHCHECK` respecting `PORT`, and OCI labels in `Dockerfile`, plus updated `compose.yaml`
- [x] **Community Applications Template & GHCR Publish:** Added `unraid/waxly.xml`, `.github/workflows/docker.yml`, and Unraid docs in `docs/wiki/Installation-and-Docker.md`

## Phase 56: Final Polish, Promoted Columns & Modal Consolidation (Completed)
- [x] **Unraid Icon & Docs Cleanup:** Created `public/icon.svg` for `unraid/waxly.xml` and removed retired `WAXLY_ACCESS_TOKEN` / `/unlock` references from `README.md` and `docs/wiki/Configuration-and-API-Keys.md`
- [x] **Promoted Indexed `cards` Columns:** Promoted `image_url`, `grade_company`, `grade_value`, `cert_number`, and `buy_thesis` from `cards.attributes` JSON to indexed SQLite columns (`drizzle/0016_woozy_goblin_queen.sql` with `json_extract` backfill) and synced writes via `extractPromotedCardColumns()` (`src/lib/validation.ts`)
- [x] **Unified `AddEditCardModal` & Final Splits:** Consolidated `OverviewView` and `CollectionView` card editing into `AppShell`'s single `<AddEditCardModal>` mount, extracted `src/lib/setCatalogPricer.ts` from `setCatalog.ts`, and extracted `CardSetAndNameFields.tsx` from `AddEditCardModal.tsx`

## Phase 57: Clean Naming, Shallow Nesting & Project-Wide Health Check (Completed)
- [x] **Codify Rules in `AGENTS.md`:** Added Non-Negotiable Invariants #9 (Clean Naming & Shallow Nesting) and #10 (Periodic Project-Wide Health Checks)
- [x] **Project-Wide Cleanup:** Renamed `ttl`/`now` to `cacheTtlMs`/`nowMs` in `services/waxly-pricer/src/adapters/webChecklists.ts`, extracted shallow helpers in `src/app/api/import/csv/route.ts` (`resolveCollectionId`, `tryMergeRow`) and `src/app/api/scan/analyze/route.ts` (`callGeminiVision`, `callOpenAiVision`), and verified `/api/portfolio/ticker` is actively covered by `e2e/sales-and-ticker.spec.ts`

## Phase 58: Architecture Map, Backend Rules & Setup Docs Sync (Completed)
- [x] **Codify Rule in `AGENTS.md`:** Updated Repo Map (`docs/ARCHITECTURE.md`, schema tables, API routes, components) and added Non-Negotiable Invariant #11 (Architecture & Setup Documentation Sync)
- [x] **Update `docs/ARCHITECTURE.md` & Wiki:** Mapped all UI routes (`/`, `/collection`, `/binders`, `/data`, `/settings`, `/login`), all `/api/*` endpoints, all 14 SQLite tables + `cards_fts` + promoted columns, backend rules (`withAuth`, integer cents, `NON_OWNED_STATUSES`, Zod + `db.transaction`, dynamic auth origins, SSRF guards), and full setup/environment variable notes; synced `docs/wiki/Architecture-and-Development.md`

## Phase 59: Enforce Static Analysis & Ban Lazy Suppressions (Completed)
- [x] **Codify Rule in `AGENTS.md`:** Added Non-Negotiable Invariant #12 (Enforce Static Analysis & Ban Lazy Suppressions — `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `as any` banned; fix root smells from lint/test feedback)
- [x] **Remove `react-hooks/exhaustive-deps` Suppression:** Refactored `src/components/scanner/useWebcamStream.ts` to sync `onStatus`/`onError` via refs instead of suppressing `eslint`

## Phase 60: Failure Resilience Rule & Upstream Timeouts (Completed)
- [x] **Codify Rule in `AGENTS.md`:** Added Non-Negotiable Invariant #13 (Plan for Failures Beyond the Happy Path — error handling, bounded timeouts, retries/backoff, idempotency, and auth/data/external security boundaries)
- [x] **Add Missing Upstream Timeouts:** Added `AbortSignal.timeout(8_000)` to `searchScryfallCards` (`src/lib/scryfall.ts`) and `AbortSignal.timeout(10_000)` to `waxly-pricer` set lookup (`src/app/api/catalog/sets/route.ts`)

## Phase 61: Atomic Last-Item Sales, Sidecar Timeout Handling & Audit (Completed)
- [x] **Atomic Sale & Undo Transactions (`src/lib/sales.ts`):** Moved `select` + inventory guard (`gte(cards.quantity, input.quantity)`) inside `db.transaction` for `recordCardSale` and `undoCardSale` so concurrent claims on the last copy or double-undo fail cleanly with a single winner, covered by `src/lib/__tests__/sales.test.ts`
- [x] **Graceful Sidecar Timeout/Error Handling (`src/app/api/catalog/sets/route.ts`):** Wrapped `waxly-pricer` set lookup in `try/catch` returning `504` on timeout and `502` on upstream/parse failures

## Phase 62: Full Codebase Alignment Sweep Against `AGENTS.md` (Completed)
- [x] **Transactional Card + Snapshot Writes:** Wrapped multi-row `cards` + `price_snapshots` writes in `db.transaction(...)` in `src/app/api/cards/route.ts` and `src/app/api/cards/[id]/route.ts`
- [x] **Bounded Upstream Timeouts in `waxly-pricer`:** Added `AbortSignal.timeout(8_000)` to `fetchScryfallComps` (`services/waxly-pricer/src/adapters/scryfall.ts`) and all eBay OAuth/Browse/Insights calls (`services/waxly-pricer/src/adapters/ebay.ts`)
- [x] **Suppression & Naming Audit:** Verified zero `@ts-ignore`/`@ts-expect-error`/`@ts-nocheck`/`as any` suppressions across `src/` and `services/waxly-pricer/src/` (only 1 justified `@next/next/no-img-element` in `CardDetailDrawer.tsx` for local `/api/cards/[id]/photo` uploads)

## Phase 63: Shared `fetchWithTimeout` & `src/lib/` Timeout Coverage (Completed)
- [x] Extract shared `fetchWithTimeout` helper (`src/lib/http.ts` + `src/lib/__tests__/http.test.ts`) preserving injectable `fetchFn` and combining caller `signal` with `AbortSignal.timeout`
- [x] Adopt `fetchWithTimeout` across `justtcg.ts`, `thecardapi.ts`, `pokemonCatalog.ts`, `tradingcardapi.ts`, `certLookup.ts`, `setCatalogPricer.ts`, `setCatalog.ts`, and `scryfall.ts`

## Phase 64: `/api/portfolio/ticker` Ownership & Snapshot Scoping (Completed)
- [x] Excluded `NON_OWNED_STATUSES` (`wanted`, `sold`) in `src/app/api/portfolio/ticker/route.ts` and scoped `getRecentSnapshotsForTicker` (`src/lib/snapshots.ts` + `snapshots.test.ts`) to the user's owned `cardIds`

## Phase 65: Consolidate Portfolio Summary & Data/Sync UX Overlap (Completed)
- [x] Updated `OverviewView.tsx` to preserve server/API `summary` (`queryPortfolioSummarySql`) across `refreshCards()`, falling back to `calculatePortfolioSummary` only when omitted
- [x] Added a **Price Sync** tab (`Sync Prices Now` + link to `/settings`) in `DataSyncView.tsx` so `/data` ("Data & Sync") aligns with its name

## Phase 66: Flatten Deeply Nested JSX Components (Completed)
- [x] Extracted shared `OverviewCardListTab`, `MoverListSection`, and `BinderRoiTab` in `src/components/overview/PortfolioInsightsTabs.tsx`
- [x] Extracted `MissingCardRow` and `MasterSetCard` in `src/components/SetCompletionPanel.tsx`

## Phase 67: Final Polish — Table/Modal Flattening, Timer Naming & Docs Sync (Completed)
- [x] Extracted `CollectionCardRow` in `src/components/CollectionTable.tsx` and `CsvFieldMappingSection` in `src/components/CsvImportModal.tsx` to flatten remaining deep JSX nesting
- [x] Renamed `interval` -> `syncIntervalHandle` in `src/instrumentation.ts` and documented `src/lib/http.ts` (`fetchWithTimeout`) + `/data` Price Sync in `docs/ARCHITECTURE.md`

## Phase 68: Sticky Viewport-Height Sidebar Footer (`AppShell`) (Completed)
- [x] Pinned desktop `<aside>` in `src/components/AppShell.tsx` with `sticky top-0 h-screen` and `overflow-y-auto` on `<nav>` so the bottom-left user/sign-out/theme bar stays visible regardless of page scroll height

## Phase 69: Per-User Notifications Center & Quiet Card Indicators (Completed)
- [x] **Schema & Migration:** Added `notifications` table (`drizzle/0017_nasty_freak.sql`) scoped by `userId` with unique `(userId, dedupeKey)` index and optional `cardId` FK
- [x] **Configurable Thresholds & Engine:** Added `notify_weekly_digest_enabled`, `notify_price_pop_percent`, `notify_price_drop_percent`, and `notify_stale_days` in `validation.ts`/`settings.ts`, implemented `src/lib/notifications.ts` (`notifications.test.ts`), and hooked into `runDailyPriceSync`
- [x] **API & UI:** Added `/api/notifications` (`GET`/`PATCH`) and `/api/notifications/refresh` (`POST` — *`refresh` endpoint & button later removed in Phase 72*) (`notifications.route.test.ts`), built `/notifications` (`NotificationsView.tsx` + `NotificationsView.test.tsx`), added sidebar unread badge in `AppShell.tsx`, quieted `CollectionTable.tsx` rows to a single bell icon linking to `/notifications?cardId=<id>`, removed the top `WeeklyDigestPanel` banner from `OverviewView.tsx`, and added threshold inputs in `PricingPreferencesSection.tsx`

## Phase 70: Scanner Revamp & Extensible Vision AI Provider Dropdown (Completed)
- [x] **Remove Heavy CLIP Indexing:** Removed `@huggingface/transformers`, `src/lib/clipMatcher.ts`, `/api/scan/clip*`, and `Pre-Index CLIP Visuals` from `SetCatalogManager.tsx` / `DataSyncView.tsx` ("Set Catalogs")
- [x] **Unified Smart Scan & Top-5 Match Picker:** Added `GET /api/scan/matches` (`scan.route.test.ts`), unified `ScannerActionBar.tsx` + `WebcamScannerModal.tsx` (Slab Barcode → Vision AI if enabled, or Local OCR + Top-5 Match Picker)
- [x] **Extensible Vision AI Registry (`src/lib/visionProviders.ts`):** Added hardcoded 8-provider Vision AI registry (Google Gemini, OpenAI, Anthropic Claude, xAI Grok, OpenRouter, Groq, Mistral, Ollama) with `visionProviders.test.ts`, `/api/scan/analyze` integration, and provider dropdown + model/endpoint controls in `VisionAiKeysCard.tsx`

## Phase 71: Eliminating Sidebar Flash on Route Transitions (Completed)
- [x] Wrapped `RouteLoadingSkeleton.tsx` in `<AppShell>` and cached `unreadNotifications` across route transitions in `AppShell.tsx` so the left sidebar stays visually locked without flashing when navigating between pages

## Phase 72: Notification Lifecycle Tabs & Dedicated Configuration Tab (Completed)
- [x] **Lifecycle Filtering & `savedAt` Column:** Added `saved_at` to `notifications` (`drizzle/0018_sticky_warstar.sql`), replaced `Refresh Alerts` & `/api/notifications/refresh` with **Unread / Read / Saved / Deleted** tabs and coherent actions (`Mark read/unread`, `Save/Unsave`, `Delete`, `Restore`, `Delete Forever`)
- [x] **Dedicated `/settings` Tab:** Extracted `NotificationsSettingsSection.tsx` into a dedicated **Alerts & Notifications** tab in `SettingsView.tsx` (covered in `SettingsView.test.tsx`)

## Phase 73: Pricing Functionality Revamp (Completed)
- [x] **Retired `waxly-pricer` Sidecar & Liquidation Fees:** Removed `services/waxly-pricer/`, its `compose.yaml` service, `CUSTOM_PRICING_API_URL`, `PricerSetImportForm.tsx`, `getLiquidationFeeConfig()`, and `Gross / Net Walk-Away` fee estimation toggles across `OverviewView`, `CollectionView`, `CollectionTable`, and `CardDetailDrawer`
- [x] **Built-in Multi-Source Valuation Engine (`src/lib/pricing/`):** Added zero-key TCG (`Scryfall`, `TCGdex`, `TCGCSV`) & Sports/Slab (`130point`, `COMC` with `0.85x` haircut, `PSA APR`) pipelines, optional keyed sources (`JustTCG`, `The Card API`, `CompSniper`, `GemRate`), plus local `sales` feedback loop, Cross-Grade Multiplier, and Base-Card Anchor fallbacks
- [x] **1 → 5+ Sample Normalization & Confidence-First UI:** Added `priceConfidence`, `priceSampleCount`, `athCents`, `prev30dCents` on `cards`, `sampleCount`/`confidence`/`granularity` on `price_snapshots` (`drizzle/0019_free_white_tiger.sql`), and a Confidence Indicator (`High Confidence`, `Medium (N/5)`, `Low (1/5)`, `Locked`) in `CardDetailDrawer.tsx`
- [x] **10,000+ Cards × 10-Year Scale Architecture:** Added `catalog_price_cache`, change-only snapshot recording, tiered compaction (`daily` 0–90d → `weekly` 90d–2y → `monthly` 2y+) in `src/lib/pricing/rollup.ts`, SQLite WAL/cache pragmas, and aggressive auto-sync on card Add/Edit
- [x] **Clean 4-Tab Configuration (`/settings`):** Reorganized `SettingsView.tsx` into **Pricing** (Sync & Preferences + built-in sources & compact optional API key selector), **AI Scanner**, **Alerts**, and **Usage** (`pricingEngine.test.ts`, `SettingsView.test.tsx`)
- [x] **Code-Smell & Build Health Pass:** Replaced `node:crypto` imports in client-shared `setCompletion.ts` & `csvPresets.ts` with Web Crypto `crypto.randomUUID()`, removed dead `endpointUrl`/sidecar SSRF branch in `thecardapi.ts`, deduplicated HTML comp fetchers in `sportsSources.ts`, and removed unused `momentumByCardId`/`athByCardId` snapshot queries on `/collection` (`next build --webpack` verified)
- [x] **Tech-Debt Pass:** Removed redundant `compactOldPriceSnapshots` call in `/api/pricing/sync`, optimized `getCardAthMapFromDb` (`snapshots.ts`) to use materialized `cards.athCents` in O(1) with `inArray` chunked fallback, routed `/api/sets` external fetches through `fetchWithTimeout`, and raised `runDailyPriceSync` default batch size to `250`
- [x] **Deep Scale & Query Pass:** Removed full-table `price_snapshots` `GROUP BY` scan in `priceSync.ts` (using `cards.lastPriceSyncAt`), replaced per-row N+1 deletes/updates in `compactHistoricalSnapshots` (`rollup.ts`) with 500-row chunked `inArray` batches, chunked `inArray` queries in `snapshots.ts` (`getSnapshotsSince`, `getRecentSnapshotsForTicker`), and scoped `getOrBackfillPortfolioHistory` (`portfolioHistory.ts`) to owned `cardIds`
- [x] **Backup & Dead-Code Pass:** Chunked `price_snapshots` `inArray` export/delete queries in `backup.ts` (`CHUNK_SIZE = 500`) for 10,000+ card collections and removed legacy `compactOldPriceSnapshots` from `snapshots.ts` (superseded by `compactHistoricalSnapshots` in `rollup.ts`)
- [x] **API & Materialized State Consistency Pass:** Replaced `.all().length` table scans in `/api/catalog/sets` with SQL `count()` and kept `cards.athCents` synchronized on manual `POST /api/cards` and `PATCH /api/cards/[id]` price edits
- [x] **Full-Repo Audit Pass:** Preserved `priceConfidence`, `priceSampleCount`, `athCents`, `prev30dCents`, and snapshot `sampleCount`/`confidence`/`granularity` in `backup.ts` round-trip restore, synchronized `athCents` on CSV import & duplicate merge (`/api/import/csv`), and verified zero `TODO`/`FIXME` markers, zero theme-violating `slate-*`/`blue-*` classes, and zero unchunked large `inArray` queries
- [x] **Code-Review Optimization Pass:** Populated `cards.prev30dCents` in `rollup.ts` + read `athCents`/`prev30dCents` in `notifications.ts`, wired `gemrate_api_key` into `certLookup.ts` + `/api/catalog/cert` and `MTGJSON` triangulation into `tcgSources.ts`/`engine.ts`, enabled hourly catch-up sync in `instrumentation.ts` when `remainingStale > 0`, added `shortLabel` + `aria-pressed` on `ApiKeysSection.tsx`, and surfaced confidence badges in `CollectionTable.tsx`
- [x] **`better-interface` Accessibility & UI Pass:** Added `:focus-visible` rings & `text-base sm:text-sm` mobile input sizing (`SecretKeyInput.tsx`, `PricingPreferencesSection.tsx`), `Escape` close + initial/restored focus + `overscroll-contain` + light-mode amber contrast + clean copy (`CardDetailDrawer.tsx`), skip-to-main-content link (`AppShell.tsx`), `scroll-pt-16` (`layout.tsx`), and a stable `role="status"` live region (`SettingsView.tsx`)
- [x] **Spotify & Sphere UI Polish Pass:** Tuned floating Obsidian surface contrast & crisp `border-white/8` tokens (`globals.css`), added floating rounded sidebar/main panels (`AppShell.tsx`), added offline-safe sans/mono font stacks, standardized `PricingPreferencesSection`, `ApiKeysSection`, and `CardDetailDrawer` onto `Card`/`Button`/`Sheet` primitives with `motion-safe:active:scale-[0.98]` press feedback & `overscroll-contain`, and raised `CollectionTable` sub-copy to `12px+`
- [x] **Full-App Styling Consistency Pass:** Unified remaining hand-rolled cards (`NotificationsSettingsSection.tsx`, `VisionAiKeysCard.tsx`, `SetCompletionPanel.tsx`, `SetCatalogManager.tsx`), hand-rolled buttons, modal backdrops (`overscroll-contain`), `focus-visible` rings, semantic theme tokens (`bg-primary`, `text-muted-foreground`, `dark:text-amber-200`), and `text-xs` (`12px+`) labels across modals, scanner staging, settings, backup, and analytics components (including matching `VisionAiKeysCard` `bg-card` surface, icon header, and `bg-background` `sm:text-sm` inputs to `Pricing`/`Alerts` tabs)

## Upcoming Gameplan (Phased Roadmap)

### Phase 74: Card Set Organization (Universal Set Catalog) — *Completed*
- [x] **74A — Dynamic Categories, First-Run Onboarding & Universal Set Schema:** Added Top 20 built-in physical card categories (`src/lib/categories.ts`) + custom user-defined games (`enabled_categories`, `custom_categories`), Drizzle migration `drizzle/0020_polite_eternals.sql` (`brand`, `eraOrSeries`, `setType`, `parentSetCode`, `isDigitalOnly` on `catalog_sets`; `subset`, `parallelOptions` on `catalog_cards`; relaxed `category` slug constraints), `CategoryOnboardingCard` first-run setup on `/` + **Games** tab in `/settings`, dynamic non-empty Category Breakdown in `OverviewView`, and enabled-game filtering in `/collection` (`categories.test.ts`, `CategoryOnboardingCard.test.tsx`, `CollectionView.test.tsx`)
- [x] **74B — Multi-Provider Directory & On-Demand Checklist Caching:** Excluded digital-only sets (`Alchemy`, `MTGO`, `TCG Pocket`, `Duel Links`/`Master Duel`) while preserving physical promos & memorabilia with `parentSetCode`/`brand`/`eraOrSeries`/`setType`, added free no-key **YGOPRODeck** (Yu-Gi-Oh!) and **Lorcast** (Disney Lorcana) providers alongside Scryfall, TCGdex, and TradingCardAPI, added 7-day auto-sync (`ensureSetDirectoryFresh`) and on-demand caching (`ensureCatalogSetCached` + `?autoCache=true`), and replaced "Install" jargon in `SetCatalogManager` with `Cached` / `Cache Checklist` (`setCatalog.test.ts`, `SetCatalogManager.test.tsx`)
- [x] **74C — Set Catalog & Browser UX (`/data`):** Built `src/lib/setBrowser.ts` (`Year • Brand` for Sports, `Era / Year` for TCGs, collapsible `parentSetCode` promo/subset hierarchies), `SetChecklistPreview.tsx` (on-demand inline card grid preview with thumbnails & price), and upgraded `SetCatalogManager.tsx` with active-game filtering (`setBrowser.test.ts`, `SetCatalogManager.test.tsx`)
- [x] **74D — Unified Set Picker & Master Set Autofill:** Built shared `SetAutocompleteDropdown.tsx` with set-type badges and `Cached` status, enabled `autoSync=true` + `autoCache=true` in `AddEditCardModal.tsx` & `CardSetAndNameFields.tsx`, and wired `SetCompletionPanel.tsx` + `POST /api/sets` to autofill `setName`, `setCode`, `targetCardCount`, and checklists directly from the universal catalog (`SetAutocompleteDropdown.test.tsx`)

### Phase 75: Grading EV ("Should I Grade This?") Calculator — *Completed*
- [x] Built integer-cent Grading EV engine (`src/lib/gradingEv.ts` with `calculateGradingEv`, `estimateGradeValuesFromRaw`, `suggestGemRateFromCard` using Vision AI pre-grade hints & condition, and PSA/CGC/SGC fee presets), added `GET /api/cards/[id]/grading-ev` (fetching live PSA 9 & PSA 10 comps via `130point` / `PSA APR` with multiplier fallback & eBay Sold links), and wired `GradingEvCalculator.tsx` into `CardDetailDrawer.tsx` (`gradingEv.test.ts`, `GradingEvCalculator.test.tsx`)

### Phase 76: Vault Treemap Heatmap & External Notification Channels — *Completed*
- [x] **Vault Concentration Treemap Heatmap:** Built binary-partition treemap layout (`src/lib/treemap.ts`) and interactive `VaultTreemapCard.tsx` placed directly on `/` (`OverviewView.tsx` below History & Categories) with `Cards` / `Games` / `Binders` grouping, 30D/ROI color scale, and click-to-open `CardDetailDrawer` (`treemap.test.ts`)
- [x] **External Notification Channels:** Added `src/lib/externalNotifications.ts` supporting Discord webhooks, `ntfy.sh`, and Pushover (with SSRF guards and 4s bounded timeouts), wired automatic dispatch on new alerts in `notifications.ts`, added `POST /api/notifications/test`, and added channel inputs + **Send Test Alert** in `NotificationsSettingsSection.tsx` (`externalNotifications.test.ts`)
- [x] **Tight First-Run Setup Gate (`src/lib/onboarding.ts`, `AppShell.tsx`, `SetupRequiredView.tsx`):** Enforced consistent onboarding across `/`, `/collection`, `/binders`, `/data`, `/notifications`, and `/settings` — hiding `+ Add Card`, `Scan`, and non-setup nav tabs until Games & Sports are configured, showing a `Setup Required` sidebar callout + `Setup` badge on Configuration, and defaulting `/settings` to the `Games` tab with a Step 1 prompt (`OverviewView.test.tsx`, `SettingsView.test.tsx`)
- [x] **Persistent Top Notification Banner (`TopNotificationBanner.tsx`, `AppShell.tsx`, `NotificationsView.tsx`):** Added a slim (`min-h-10`), sticky top-bar notification banner above `<header>` showing either unread alert count + latest alert preview + `View alerts` / `Mark all read` CTA, or `"All caught up — no new notifications."` + `View history` CTA when empty, with smooth collapse/fade dismissal persisted in `localStorage` (`waxly.topNotificationBanner.dismissedSignature`) that automatically re-opens when new unread notifications arrive (`TopNotificationBanner.test.tsx`)
- [x] **Notifications Multi-Select, Purge All Deleted & 30-Day Retention (`NotificationsView.tsx`, `notifications.ts`, `validation.ts`):** Added per-item checkboxes, Select All toggle, and bulk action bar (`Mark Read` / `Mark Unread`, `Save` / `Unsave`, `Delete`, `Restore`, `Delete Forever`), added **Purge All Deleted** (`purge_deleted` action), and added automatic 30-day cleanup (`purgeExpiredDeletedNotifications`) on sync/fetch (`notifications.test.ts`, `NotificationsView.test.tsx`)

### 2026 CSS & Styling Modernization — *Completed*
- [x] **Phase A — `globals.css` Tokens & `@layer base`:** Migrated `:root` + `.dark` color tokens to `oklch()` + `light-dark()` with `color-scheme: light dark`, added fluid `clamp()` typography tokens (`--text-kpi`, `--text-page-title`), added zero-specificity `:where()` base rules (`text-wrap: balance`, `text-wrap: pretty`, `:focus-visible`), and added a global `@media (prefers-reduced-motion: reduce)` safeguard
- [x] **Phase B — UI Primitives (`src/components/ui/`):** Replaced `top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2` in `dialog.tsx` with `inset-0 m-auto` + `motion-safe:` animation guards, removed `!important` (`size-3!`) in `badge.tsx`, updated `table.tsx` to logical `text-start` + `has-[[role=checkbox]]:pe-0`, and added `Textarea` (`src/components/ui/textarea.tsx`) with `field-sizing-content` (`textarea.test.tsx`)
- [x] **Phase C — Feature Components, Media & Cleanup:** Migrated `<textarea>` inputs in `AddEditCardModal.tsx`, `CsvImportModal.tsx`, and `CustomSetForm.tsx` to `Textarea`, added `aspect-[5/7]` + explicit `width`/`height` on card `<img>` tags in `CardDetailDrawer.tsx` and `SetChecklistPreview.tsx`, applied `@container` + fluid `clamp()` typography in `PortfolioKpiGrid.tsx` and `AppShell.tsx`, modernized icon centering & logical spacing in `SecretKeyInput.tsx` and `SetChecklistPreview.tsx`, and fixed `dark:hover:text-amber-200` hover contrast in `CollectionTable.tsx`
- [x] **Edit Card Unsaved-Changes Guard (`AddEditCardModal.tsx`):** Added lightweight in-memory dirty-state tracking (`Unsaved changes` header badge) and a `Discard unsaved changes?` confirmation `Dialog` (`Keep editing` / `Discard changes`) on `Cancel`, `X`, and `Escape` (`AddEditCardModal.test.tsx`)
- [x] **Remove `In Deck` Status & Rename `Binders & Boxes`:** Removed `"in_deck"` card status and `"deck"` collection type (with automatic DB startup migration to `"vaulted"`/`"box"` plus backward-compatible CSV/backup import mapping), and renamed `"Binders & Vaults"` to `"Binders & Boxes"` across `AppShell.tsx`, `BindersView.tsx`, `CollectionModal.tsx`, `binders/error.tsx`, `OverviewView.test.tsx`, `e2e/smoke.spec.ts`, and `docs/`
- [x] **`Sold` Status, Sale Price Prompt & `/transactions` Page:** Renamed `"Sold / Archived"` to `"Sold"`, added a `Record Card Sale` dialog in `AddEditCardModal.tsx` when changing an existing card's status to `sold` (auto-filled from `marketValue`, editable, posting to `POST /api/cards/[id]/sell` to archive from active Collection), and added dedicated `/transactions` route (`TransactionsView.tsx`) tracking Purchases, Sales, and Realized P&L (`TransactionsView.test.tsx`, `AddEditCardModal.test.tsx`)
- [x] **Remove Master Set Completion & Enforce Quantity Increment:** Removed `SetCompletionPanel`, `setCompletion.ts`, `/api/sets`, and `tracked_master_sets` backup allowlist; updated `POST /api/cards` and `AddEditCardModal.tsx` to increment existing card quantity instead of creating duplicate listings (`cards.route.test.ts`); cleared all cards from `data/playground.db` and removed `#N` name suffixing in `scripts/seed-playground.ts`
- [x] **Global `@container/main` KPI Grid Fix (`AppShell.tsx`, `PortfolioKpiGrid.tsx`, `TransactionsView.tsx`):** Moved the container query context to `<main>` (`@container/main`) in `AppShell.tsx` and updated KPI grids to `@md/main:grid-cols-2 @4xl/main:grid-cols-4` so 4-card rows render cleanly without self-querying `@container`
- [x] **Scalable `Binders & Boxes` Layout (`BindersView.tsx`):** Added 4-up storage KPI strip (Total Locations, Stored Cards, Stored Market Value, Loose / Unassigned), search input, type filter pills (`All`/`Binders`/`Boxes`/`Vaults`), sort selector, dense `Table` default view, and `Table | Grid` toggle (`BindersView.test.tsx`)
- [x] **Remove `Sales Ledger` Remnant from `/collection`:** Removed the `Inventory | Sales Ledger` toggle and duplicate sales fetch/state from `CollectionToolbar.tsx` and `CollectionView.tsx` so `/transactions` is the single home for sales & purchase history
- [x] **Batch Edit Dialog (`BulkActionsBar.tsx`, `/api/cards/bulk`):** Replaced inline `<select>` + button pairs in `BulkActionsBar` with a streamlined action bar (`N selected | Batch Edit | Sync Prices | Delete | Clear`) and a multi-field `Batch Edit` `Dialog` backed by `action: "edit"` in `POST /api/cards/bulk` (`BulkActionsBar.test.tsx`)
- [x] **Rename `Overview` to `Dashboard`:** Updated sidebar nav label, page heading, error boundary, tests, and `STATE.json` from `Overview` to `Dashboard` (`AppShell.tsx`, `OverviewView.tsx`, `app/error.tsx`)
- [x] **Dependabot & Security Hygiene (Dec 2026):** Updated `lucide-react` (`1.89.0`), `next` (`16.5.1`), `shadcn` (`4.24.1`), `sharp` (`0.35.6`), `@playwright/test` (`1.65.2`), `@vitejs/plugin-react` (`6.3.1`), `eslint-config-next` (`16.5.1`), patched transitive `minimatch` (`>= 11.0.10`, resolving `GHSA-3924-r96c-gp9w`), and bumped `docker/setup-qemu-action@v4`, `docker/login-action@v4`, and `docker/metadata-action@v6` in `.github/workflows/docker.yml` (`pnpm audit`: 0 vulnerabilities, `pnpm check` passed)
- [x] **Playground Seeder Upgrade (`scripts/seed-playground.ts`):** Increased default `--cards` from `60` to `500` (max `5000`), reused existing collections by name on non-reset runs, and used `findMatchingCard` (`src/lib/duplicates.ts`) to increment `quantity` on matching cards instead of capping at `SAMPLE_POOL.length` or creating duplicate rows
- [x] **Collection Filter Performance & UI Polish (`CollectionView.tsx`, `AppShell.tsx`, `CardDetailDrawer.tsx`, `portfolioQuery.ts`, `PortfolioKpiGrid.tsx`):** Eliminated the `/api/notifications` waterfall on every `/collection` filter/search change, stopped client-side double-filtering of stale pages during server-paginated queries, deduplicated `GET /api/cards` fetches via `lastFetchedUrlRef` (removing StrictMode mount/duplicate fetches and bypassing debounce on instant filter/select clicks), reset `page` to `1` on filter/sort changes, added `AbortController` + `ignore` cleanup to `CollectionView`, `AppShell`, and `CardDetailDrawer`, rounded `roiPercent` to 2 decimals in `queryPortfolioSummarySql` and `PortfolioKpiGrid`, and tightened table horizontal padding across `CollectionTable`, `BindersView`, and `TransactionsView`
- [x] **End-to-End UX Polish Round 3 (`PortfolioInsightsTabs.tsx`, `PortfolioKpiGrid.tsx`, `CardDetailDrawer.tsx`, `hygiene.ts`, `CollectionTable.tsx`, `TransactionsView.tsx`, `NotificationsView.tsx`, `AppShell.tsx`, `AddEditCardModal.tsx`):** Hid empty `Alerts` tab when no sell signals or hygiene issues exist, wrapped ROI% cleanly in `PortfolioKpiGrid`, added `Escape` key closing to `CardDetailDrawer`, aligned `calculateCardMomentum` (`±3%` vs older 30D baseline) so Rising/Cooling labels match sparklines, eliminated `1280×800` horizontal table overflow on `/collection` and `/transactions`, styled `$0.00` Realized P&L neutrally when 0 sales exist, hid duplicate `TopNotificationBanner` on `/notifications` while syncing unread count via `waxly:notifications-updated`, and added `max-h-[90vh] overflow-y-auto` to `AddEditCardModal`

### Phase 78: Vault MCP Server (`@modelcontextprotocol/sdk`) — *Completed*
- [x] **Vault MCP Server & Scoped Bearer Auth (`src/mcp/tools.ts`, `src/lib/mcpAuth.ts`, `src/app/api/mcp/route.ts`, `src/app/api/mcp/tokens/route.ts`, `scripts/mcp-server.ts`, `McpTokensSection.tsx`):** Added `mcp_tokens` table (SHA-256 hashed `wx_...` tokens with `read` / `write` scopes), Streamable HTTP endpoint (`/api/mcp`), local `stdio` CLI (`pnpm mcp`), 9 user-scoped tools (`search_cards`, `get_portfolio_summary`, `get_binders`, `get_vault_insights`, `build_trade_bundle`, `estimate_grading_ev`, `upsert_card`, `update_card`, `log_sale`), **MCP / AI** token management tab in `/settings`, Vitest coverage (`mcpAuth.test.ts`, `mcp.route.test.ts`, `McpTokensSection.test.tsx`), and [MCP-Server.md](wiki/MCP-Server.md)
- [x] **UI/UX Consistency & Self-Explanatory Layout Polish (`BindersView.tsx`, `CollectionModal.tsx`, `CollectionView.tsx`, `SettingsView.tsx`, `PricingPreferencesSection.tsx`, `CategoryOnboardingCard.tsx`, `McpTokensSection.tsx`, `TransactionsView.tsx`, `SalesLedgerPanel.tsx`, `PortfolioInsightsTabs.tsx`):** Standardized page subtitles across `/binders`, `/collection`, and `/settings`; moved `+ New Binder / Box` into the `/binders` toolbar and added inline **Edit** support via `CollectionModal`; surfaced HTTP error states and an inline 3-step setup guide in `McpTokensSection`; replaced the duplicate `Sync All Cards Now` button in `/settings` with a link to `/data` and aligned `Pricing` dropdowns; fixed `"Overview"` → `"Dashboard"` copy; added `Go to Collection` + clickable card links on `/transactions`; and added `ChevronRight` cues on Dashboard card rows

### Phase 79: Codebase Optimization & Scalability — *Completed*
- [x] **Step 1 — Documentation & Spec Sync:** Remove stale `/api/sets` from `docs/ARCHITECTURE.md`, add `mcp_tokens` to SQLite Data Models, and update `docs/wiki/Home.md` for `Binders & Boxes` and `/transactions`
- [x] **Step 2 — Shared `cardMutations` Domain Helpers:** Extract `upsertOwnedCard` and `recordCardSale` into `src/lib/cardMutations.ts` (with `cardMutations.test.ts`) so `POST /api/cards`, `POST /api/cards/[id]/sell`, and `src/mcp/tools.ts` share one tested path
- [x] **Step 3 — Split `src/lib/setCatalog.ts`:** Extract SQLite queries (`src/lib/catalog/queries.ts`) and upstream provider syncers (`src/lib/catalog/syncProviders.ts`) while keeping `src/lib/setCatalog.ts` as a thin barrel
- [x] **Step 4 — Slim Dashboard (`/`) RSC Payload:** Compute `topCards`, `recentCards`, `binderRoi`, and treemap inputs server-side in `src/app/page.tsx` so `/` stays constant-memory for 5,000+ unique cards
- [x] **Step 5 — Modal Sticky Footer & Narrow Table Fit:** Pin `AddEditCardModal` header/footer with scrollable body (`max-h-[90vh]`) and compact `CollectionTable` below `lg` to eliminate horizontal clipping on `< 1024px` panes
- [x] **Transactions Pagination & Playground Sales Seeding (`TransactionsView.tsx`, `CollectionPaginationBar.tsx`, `scripts/seed-playground.ts`):** Added pagination (`25 / 50 / 100 / All` with page reset on tab/search change) to `/transactions`, and updated `scripts/seed-playground.ts` to seed 15 realistic `sales` rows across eBay/TCGplayer/Card Show/LCS alongside the 500 card entries
- [x] **Card Delete Confirmation Dialog & State Fix (`CollectionView.tsx`, `CollectionView.test.tsx`):** Added `Dialog`-based confirmation matching `AddEditCardModal`'s discard UI for both single-card and bulk card deletion (replacing `window.confirm` and immediate row deletion), decremented `serverTotal`, cleared selection/detail drawer on delete, surfaced API errors, and refreshed the current paginated slice on `serverPaginated` delete
- [x] **Full UI Verification & `docs/UI_UX_FLOWS.md` (`src/app/transactions/page.tsx`, `CollectionModal.tsx`, `docs/UI_UX_FLOWS.md`):** Verified all 7 routes in the live browser, fixed `/transactions` Realized P&L to deduct `feesCents` and `shippingCents` (matching Dashboard), updated `CollectionModal` submit label to `Save Changes` when editing, and created `docs/UI_UX_FLOWS.md` mapping every route, element, modal/drawer, and core process flow
- [x] **Free Offline Card-Scanning Test Suite & OCR Parser Fix (`src/lib/__tests__/scannerPipeline.test.ts`, `scripts/test-scan-ocr.ts`, `src/lib/scanner.ts`, `package.json`):** Added synthetic card-image fixture tests (`sharp` SVG→PNG → `preprocessCardImageForOcr` → `searchCatalogCards` + slab barcode parsing) and `pnpm test:scan` (real `tesseract.js` OCR on MTG, Pokémon, and PSA slab PNGs); fixed `parseOcrTextToCardDraft` so `#US1 RC` numberZone lines are skipped instead of shadowing the card/set title
- [x] **Global `/better-ui` Polish & Updated Theme Principles (`AGENTS.md`, `CsvImportModal.tsx`, `CsvExportModal.tsx`, `AddEditCardModal.tsx`, `SetAutocompleteDropdown.tsx`, `CardSetAndNameFields.tsx`, `WebcamScannerModal.tsx`, `SetChecklistPreview.tsx`, `CardDetailDrawer.tsx`, `BindersView.tsx`, `PortfolioHistoryChart.tsx`, `CardPriceSparkline.tsx`):** Updated `AGENTS.md` Invariant #3 to codify `oklch()`/`light-dark()` Light & Dark Mode tokens, `overscroll-contain` on scrollable overlays/dropdowns, `outline-black/10 dark:outline-white/10` on card `<img>` artwork, concentric nested radii, and CSS variable SVG tokens across charts
- [x] **Codebase Deduplication & Best-Practice Pass (`authContext.ts`, `select.tsx`, `pollJob.ts`, API routes):** Added `parseValidatedBody` in `src/lib/authContext.ts` (with `authContext.test.ts` coverage) and adopted it across `cards`, `cards/[id]/sell`, `notifications`, and `mcp/tokens`; added shared `<Select>` UI primitive (`src/components/ui/select.tsx`) in `BindersView` & `CollectionModal`; and added `AbortSignal.timeout(10_000)` to `src/lib/pollJob.ts`

### Phase 80: Pricing Engine, Cost Basis Accuracy & Notification Rework — *Complete*
- [x] **Split Sold Market Value vs. Listed Price & Stabilize Valuation:** Separated **Sold Market Value** (`marketValueCents`, completed/sold comps only, driving portfolio value & unrealized P&L) from **Asking / Listed Price** (`listedPriceCents`, active listings e.g. COMC / TCGCSV `midPrice`), added `normalizeListedObservations` & `computeAskSpreadPercent`, gated `recordCardValuation` so 1-comp `low`-confidence probes never overwrite an existing non-zero `marketValueCents`, and surfaced `Ask` + spread in `CollectionTable`, `CardDetailDrawer`, and `AddEditCardModal`
- [x] **Cost Basis Accuracy (`costBasisSource` & Explicit Shortcuts):** Added `costBasisSource` (`"manual" | "estimated" | "pulled" | "unknown"`) on `cards` (with Drizzle migration `0022_mature_robbie_robertson.sql`), skipped `"zero_cost"` hygiene warnings for intentional `"pulled"` cards, added 1-click `Use Sold Value` / `Pack Pull ($0)` shortcuts in `AddEditCardModal`, and added a batch `Default Cost Basis` selector (`Leave Unknown` / `$0 (Pack Pull)` / `Match Sold Value`) in `WebcamScannerModal`
- [x] **Rework Notification System:** Consolidated `missing_valuation` and `stale_sync` hygiene alerts into 1 summary notification per category per ISO week, gated `price_pop` / `price_drop` / `ath_reached` alerts on `priceConfidence` (skipping `1`-comp `low`-confidence probes) and a configurable `$5.00` materiality floor, capped per-type weekly price alerts at `10`, added `notify_hygiene_alerts_enabled` / `notify_ath_alerts_enabled` / `notify_min_card_value_dollars` controls in Settings, and added category filter pills (`All Types`, `Price Moves`, `Weekly Report`, `Vault Hygiene`) in `NotificationsView`

### Phase 80.1: Runtime Performance & Bundle Optimization — *Completed*
- [x] **Client Bundle Split (`cardConstants.ts`, `usageConstants.ts`):** Extracted pure constants/types out of `validation.ts`, `categories.ts`, and `usageStats.ts` so 26 client components no longer pull `zod` or `drizzle-orm` into app chunks (cutting initial dev JS/CSS payload from ~9.9 MB to ~7.1 MB)
- [x] **Server-Side `/transactions` Pagination & Search (`transactionsQuery.ts`, `/api/transactions`, `TransactionsView.tsx`):** Replaced 5,000-row RSC serialization and synchronous client filtering with SQLite `SUM`/`COUNT`/`UNION ALL` pagination (`25 / 50 / 100 / 250`) and 150ms debounced search with `AbortController` (`"Pikachu"` search reduced from 5,576 ms to 631 ms; initial load 345 ms)
- [x] **Collection Table Virtual Paint & Safe Page Caps (`CollectionPaginationBar.tsx`, `CollectionTable.tsx`, `CollectionView.tsx`):** Replaced unbounded `All` (5,000-row DOM freeze) with `250 / page` when `totalCount > 250`, wrapped `CollectionCardRow` in `React.memo`, added `[content-visibility:auto]` row painting, and compacted cell padding for narrow viewports
- [x] **Fetch Deduplication & Scryfall Caching (`notificationsClient.ts`, `useWebcamStream.ts`, `McpTokensSection.tsx`, `scryfall.ts`):** Deduplicated StrictMode/mount fetches for `/api/notifications`, `/api/scan/analyze`, and `/api/mcp/tokens` (eliminating `net::ERR_ABORTED` on `/api/notifications`), and added a 5-minute in-memory LRU cache (max 100 queries) in `searchScryfallCards` (repeat lookup 5,920 ms -> 635 ms)
- [x] **Agent Workflow & `AGENTS.md` Refinement (`AGENTS.md`, `docs/STATE.json`):** Formalized the 4-step one-feature-per-chat lifecycle (`docs/HANDOFF.md` boot/wrap-up protocol, `last_security_check` daily Dependabot/audit gate in `docs/STATE.json`, non-trivial plan gate), grouped invariants by domain, updated the Repo Map, and preserved Next.js auto-generated comment markers

### Phase 81: Card Image Resolver — *Completed*
- [x] **Tiered External Card Image Lookup & "Find Image" Picker (`CardDetailDrawer.tsx`, `CardImagePickerPanel.tsx`, `src/lib/images/resolver.ts`, `/api/cards/[id]/image`):** Added Tier 1 lookup across local `catalog_cards`, Scryfall, Pokémon TCG, TCGdex, and TheCardAPI plus optional Tier 2 Serper (`serper_api_key`) fallback with SSRF-safe `https://` validation, wired `GET/PATCH /api/cards/[id]/image` (`withAuth` + `userId`-scoped), added the **"Find Image"** picker in `CardDetailDrawer`, and kept `sharp`-compressed (`400×560` WebP) local photo uploads strictly opt-in.

### Phase 82: Playwright E2E Suite Audit & Refresh — *Completed*
- [x] **Audit & Fix Existing E2E Specs (`e2e/*.spec.ts`):** Configured `enabled_categories` in `e2e/auth.setup.ts` to satisfy the Phase 76 first-run setup gate, updated `binders-and-bulk.spec.ts` for the Batch Edit dialog, updated `settings-persistence.spec.ts` and `smoke.spec.ts` for current `/settings` tabs and delete confirmation dialogs, removed the stale `"Master Set Completion"` check in `want-list-and-sets.spec.ts`, and added `e2e/transactions-and-image-picker.spec.ts` covering `/transactions` and the **Find Image** picker (`12 passed` in `pnpm test:e2e`).

### Phase 83: Bulk "Auto-Fill Missing Images" — *Completed*
- [x] **Bulk Missing-Image Backfill (`/data`, `/collection`, `src/lib/images/backfill.ts`, `/api/images/backfill`, `/api/jobs`):** Added `runMissingImagesBackfill` & `countCardsMissingImages` (Tier 1 only, concurrency-bounded, SSRF-checked, never overwriting existing photos/URLs), wired `POST /api/images/backfill` + `images_backfill` background job with live progress polling, added **Auto-Fill Missing Images** in `DataSyncView` (`/data`) and **Fill Images** in `BulkActionsBar` (`/collection`), and added Vitest coverage (`imagesBackfill.test.ts`, `api/images/backfill/__tests__/route.test.ts`, `BulkActionsBar.test.tsx`).

### Phase 84: Collection Triage Quick-Filters — *Completed*
- [x] **1-Click Triage Filter Chips (`/collection`, `cardConstants.ts`, `cardsQuery.ts`, `GET /api/cards`):** Added `TRIAGE_FILTERS` & `matchesTriageFilter` (`missing_image`, `unknown_cost`, `stale_sync`, `low_confidence`), SQL query support in `queryCardsPage` & `GET /api/cards`, and toggleable triage chips in `CollectionToolbar` / `CollectionView` (`cardsQuery.test.ts`, `CollectionView.test.tsx`).

### Phase 85: Sync Diagnostics & Grading EV Caching — *Completed*
- [x] **Sync Skip/Failure Breakdown & Grading EV Cache (`/data`, `priceSync.ts`, `/api/cards/[id]/grading-ev`):** Added `skipReasons` (`locked`, `fresh`, `noData`, `lowConfidencePreserved`) to `DailySyncSummary`, surfaced diagnostics & error samples in `DataSyncView` (`/data`), and added a bounded 10-minute TTL comp cache (`clearGradeCompCache`) to `GET /api/cards/[id]/grading-ev` (`priceSync.test.ts`, `grading-ev/__tests__/route.test.ts`).

### Phase 86: Scanner Batch Commit Preview — *Completed*
- [x] **Duplicate-Merge & Auto-Image Preview (`POST /api/scan/preview`, `BatchScanStagingTray.tsx`, `WebcamScannerModal.tsx`):** Added `POST /api/scan/preview` (`withAuth` + Zod) checking `findMatchingCard` and Tier 1 artwork (`resolveCardImageCandidates` with `includeTier2: false`), surfaced `+1 Qty (has N)` / `New` badges and an **Auto-attach artwork** toggle in `BatchScanStagingTray`, and included resolved `imageUrl` when committing staged items (`scan/preview/__tests__/route.test.ts`, `BatchScanStagingTray.test.tsx`).

### Phase 87: Self-Hosted SearXNG & Zero-API-Key Stack — *Completed*
- [x] **SearXNG Web/Image Search & Keyed API Removal (`compose.yaml`, `docker/searxng/settings.yml`, `src/lib/webSearch.ts`, `src/lib/pricing/disambiguate.ts`, `POST /api/pricing/identify`):** Added opt-in `searxng` Docker profile with pre-enabled JSON output, built `searchWebWithSearxng` (15-min bounded TTL cache, `general` + `images`), wired Tier 2 image search (`resolver.ts`) and **Smart Identify** (`AddEditCardModal.tsx`) to SearXNG, and removed all 6 keyed pricing/image/catalog/cert APIs (`thecardapi`, `tradingcardapi`, `justtcg`, `compsniper`, `gemrate`, `serper`) while keeping optional Vision AI keys (`gemini_api_key`, `openai_api_key`) (`webSearch.test.ts`, `disambiguate.test.ts`).

### Phase 88: Mass Price Resync & Top-Right Sync Log — *Completed*
- [x] **Tracked Mass & Batch Resync + Global Sync Log (`priceSync.ts`, `POST /api/jobs`, `instrumentation.ts`, `BulkActionsBar.tsx`, `CollectionView.tsx`, `SyncStatusIndicator.tsx`, `AppShell.tsx`):** Added `cardIds` scoping and incremental `onProgress` reporting to `runDailyPriceSync` and `/api/jobs` (`price_sync`), recorded daily `instrumentation.ts` runs as `price_sync` jobs, added a **Resync market prices after saving** option to the multi-select **Batch Edit** dialog and wired bulk sync to tracked jobs, and added the top-right `SyncStatusIndicator` header pill + **Price Sync & Activity Log** dialog (`priceSync.test.ts`, `BulkActionsBar.test.tsx`, `SyncStatusIndicator.test.tsx`).

### Phase 89: Full-Vault Uncapped Manual Resync — *Completed*
- [x] **Uncapped / Multi-Chunk Global Resync (`priceSync.ts`, `POST /api/jobs`):** Added internal 100-card chunking (`INTERNAL_SYNC_CHUNK_SIZE`) inside `runDailyPriceSync` when `batchSize <= 0`, defaulted `POST /api/jobs` (`price_sync`) to `batchSize: 0` so **Resync All Prices** and **Sync Prices Now** resync the entire vault while reporting cumulative `(checked, total)` progress against the full card count (`priceSync.test.ts`).

### Phase 90: In-Session Google Account Linking — *Completed*
- [x] **Connected Sign-In & Google Linking (`betterAuth.ts`, `AccountSection.tsx`, `SettingsView.tsx`, `/settings`, `AppShell.tsx`):** Enabled Better Auth `account.accountLinking` (`trustedProviders: ["google"]`, `allowDifferentEmails: true`) with `getLinkedProviderIds()`, added the **Account** tab (`?tab=account`) in Configuration so signed-in email/password users can connect or disconnect Google directly without logging out, and linked the sidebar user pill to `/settings?tab=account` (`AccountSection.test.tsx`).

### Phase 91: Confidence-Scored Image Resolution & Narrowing — *Completed*
- [x] **Image Confidence Scoring & Backfill Gating (`resolver.ts`, `backfill.ts`, `CardImagePickerPanel.tsx`):** Added `scoreImageCandidate` (`0–100` across name, set, card number, year, noise, and CDN host), narrowed **Find Image** results to the top `3–4` highest-scoring matches with confidence badges (`%`), enabled Tier 2 SearXNG fallback in `runMissingImagesBackfill`, and gated automatic backfill writes on `minConfidenceScore >= 70` (`imageResolver.test.ts`, `imagesBackfill.test.ts`).

### Phase 92: 90% Image Auto-Select, Detail Review Notice & Collection Icon — *Completed*
- [x] **90% Threshold, Detail Notice & Artwork Indicator (`backfill.ts`, `CardDetailDrawer.tsx`, `CollectionTable.tsx`, `/api/cards/[id]/image`, `/api/cards/[id]/photo`):** Raised `runMissingImagesBackfill` default `minConfidenceScore` to `90`, recorded `imageReviewNeeded` / `imageBestConfidence` when skipped (cleared on manual selection or photo upload), surfaced the `< 90%` notice inside `CardDetailDrawer` only, and added a subtle artwork icon beside card names in `CollectionTable` (`imagesBackfill.test.ts`, `CardDetailDrawer.test.tsx`).

### Phase 93: Codebase Refactoring & Standardization — *Completed*
- [x] **Decompose Oversized Components:** Split `AddEditCardModal.tsx` (`1,071` → `627` lines via `useCardForm.ts`), `CardDetailDrawer.tsx` (`732` → `593` lines via `CardVisualSection.tsx` & `CardSalesSection.tsx`), `WebcamScannerModal.tsx` (`683` → `233` lines via `useScannerPipeline.ts`), and `CollectionView.tsx` (`679` → `262` lines via `useCollectionState.ts`).
- [x] **Migrate Remaining Raw `<select>` Elements:** Replaced all 23 remaining inline `<select>` elements across `src/components/` with the shared `<Select>` primitive (`src/components/ui/select.tsx`).
- [x] **Cooperative Job Cancellation (`jobQueue.ts`, `priceSync.ts`, `backfill.ts`, `POST/PATCH /api/jobs`, `SyncStatusIndicator.tsx`):** Added `JobStatus = "cancelled"`, `cancelJob` / `isJobCancelled`, overwrite guards in `updateJobProgress` / `completeJob` / `failJob`, `shouldCancel` hooks in `runDailyPriceSync` and `runMissingImagesBackfill`, `PATCH /api/jobs`, and a **Cancel Sync** button inside the Sync Log dialog (`jobQueue.test.ts`, `imagesBackfill.test.ts`, `SyncStatusIndicator.test.tsx`).
- [x] **Uncap `images_backfill` Batching (`DataSyncView.tsx`, `backfill.ts`, `POST /api/jobs`):** Removed the hardcoded `{ batchSize: 100 }` limit in `DataSyncView.tsx` and supported `batchSize: 0` (default) in `runMissingImagesBackfill` & `POST /api/jobs` so full-vault missing-image backfills process all eligible cards.

### Phase 94: Pricing Engine Accuracy & Caching Hardening — *Completed*
- [x] **Print/Set-Aware TCG Lookups (`tcgSources.ts`):** Added `setName`/`cardNumber` exact-print matching for Scryfall (`/cards/search?unique=prints`), scored candidate ranking for TCGdex (`localId` + set prefix instead of `list[0]`), and scored non-sealed matching for TCGCSV (`extendedData.Number`).
- [x] **Structured HTML Comp Parsing (`sportsSources.ts`):** Replaced full-HTML `$X.XX` scraping with `extractCompPricesFromHtml` (JSON fast path, strips `<script>`/`<style>`/`<header>`/`<footer>`/`<nav>`, filters shipping/lot/noise rows).
- [x] **Fix `lookupLocalSalesCents` Unit-Price Double-Division (`sportsSources.ts`):** Stopped dividing unit `sales.salePriceCents` by `quantity`, and added `setName` & `maxAgeMs` scoping.
- [x] **Per-Set TCGCSV Caching (`tcgSources.ts`):** Cached `${categoryId}/${groupId}/products+prices` in `catalog_price_cache` for 24h so multi-card syncs from the same set download once.
- [x] **Median TCG Triangulation (`engine.ts`):** Replaced unweighted mean with `computeMedian` across Scryfall/TCGdex/TCGCSV/MTGJSON feeds.
- [x] **Freshness Window for Local Sales (`engine.ts`):** Short-circuit on `local-sales` only when `>= 2` sales are within 90 days; otherwise blend with live comps or fall back to historical sales.
- [x] **Raw TCG Condition Adjustments (`normalize.ts`, `engine.ts`):** Added `applyConditionMultiplier` (`NM: 1.0`, `LP: 0.85`, `MP: 0.70`, `HP: 0.50`, `DMG: 0.30`; unchanged for `GRADED`).
- [x] **Variant-Safe Cache Keys (`engine.ts`):** Added `year`, `parallel`, and `isRookie` to `buildCacheKey` so sports variants never collide in `catalog_price_cache`.
- [x] **Explicit `"preserved"` Sync Status (`rollup.ts`, `schema.ts`, `syncStatus.ts`):** Stopped silently writing `lastPriceSyncStatus: "updated"` when a low-confidence probe is skipped over an existing baseline (covered in `pricingEngine.test.ts`).

### Phase 95: Variant-Aware Image Scoring & Clean-Scan Ranking — *Completed*
- [x] **Condition/Parallel-Aware Image Scoring (`resolver.ts`, `backfill.ts`, `/api/cards/[id]/image`, `/api/scan/preview`):** Passed `condition`/`gradeCompany`/`gradeValue`/`parallel` into `CardImageLookupTarget`, penalized slab & parallel/variation mismatches on raw base cards, separated clean flat-scan hosts (`comc.com`, `tcdb.com`, `sportscardspro.com`, `scryfall`, `tcgdex`) from marketplace photos (`i.ebayimg.com`, `psacard.com` when raw), rebalanced weights to avoid `100%` saturation, and tightened SearXNG queries (`-lot -break`) (`imageResolver.test.ts`).

### Phase 96: Canonical Card Identifiers & Variant Metadata — *Completed*
- [x] **Zero-Migration Attribute Schema (`validation.ts`, `cardConstants.ts`):** Added optional `setCode`, `externalId`, `variation`, `subset`, `serialNumber`, and `language` to `mtgAttributesSchema` / `sportsAttributesSchema` and `buildCardAttributes`.
- [x] **Direct `externalId` Fast Path & Variant Scoring (`resolver.ts`, `backfill.ts`, `/api/cards/[id]/image`):** Added zero-ambiguity direct fetch for Scryfall UUIDs and TCGdex IDs (respecting `language`, returning `100%`), and wired `setCode`, `variation`, `subset`, `serialNumber`, and `isRookie` into SearXNG queries and candidate scoring (`imageResolver.test.ts`).
- [x] **Exact-Print Pricing & Cache Separation (`tcgSources.ts`, `engine.ts`):** Wired `externalId`, `setCode`, and `language` into Scryfall/TCGdex pricing lookups and added `variation`/`subset` + `serialNumber` to `buildCacheKey`.
- [x] **UI Capture & Optional Sports Fields (`useCardForm.ts`, `AddEditCardModal.tsx`, `CardAttributesSection.tsx`):** Auto-captured `setCode` and `externalId` from set/card catalog suggestions and added optional `Variation / Insert` and `Serial #` inputs for Sports cards.

### Phase 97: UI/UX Audit Quick Wins & Bug Fixes — *Completed*
- [x] Fix horizontal table overflow clipping `Actions` buttons at 1440px on `/binders` and `/notifications`.
- [x] Fix native `<select>` vertical text alignment & caret spacing in shared `src/components/ui/select.tsx`.
- [x] Rename misleading `"Sold Value"` / `"Sold value"` labels on owned cards in `CardDetailDrawer` and `NotificationsView`/`notifications.ts` to **`Market Value`**.
- [x] Default `Force refresh already-fresh cards` to **unchecked** in `SyncStatusIndicator` and align schedule/log wording (*daily* vs *hourly*, `Card Artwork` vs `Image Backfill`).
- [x] Format large card/set counts with thousands separators (`2,000`, `8,127`) across Dashboard, Collection, Binders, Transactions, and Data & Sync.
- [x] Rename Dashboard bottom tab `Alerts` (Sell Signals / Take Profit) to **`Sell Signals`** to avoid colliding with sidebar `Alerts`.

### Phase 98: Navigation & IA Cleanup (`Data & Sync` / `Set Catalogs`) — *Completed*
- [x] Rename `Data & Sync` → `Import & Backup` since manual sync lives in the top-right `Sync & Activity Log` modal.
- [x] Remove manual `+ Add Custom / Sports Set` form from `SetCatalogManager.tsx` and simplify its 3-row toolbar.
- [x] Relocate Set Catalogs out of CSV/Backup into Configuration → Catalog and hide `Preview Cards` / `Cache Checklist` on `0 cards` sets.
- [x] Fix broken `"Run manual sync in Data & Sync →"` cross-reference on Configuration → Pricing tab (and stale notification copy in `notifications.ts`).

### Phase 99: Math Sanity, Polish & Performance — *Completed*
- [x] Reconcile `Unrealized P&L` between Dashboard and Binders (`bindersQuery.ts`, `BindersView.tsx`), and show `—` in `CardDetailDrawer` when cost basis is `Unknown`.
- [x] Add Fees / Shipping breakdown to `/transactions` KPI strip so gross vs. net Realized P&L reconciles visually.
- [x] Clarify `→ Flat` badge with exact `%` delta and 7D vs. 30D tooltip in `CardPriceSparkline.tsx`.
- [x] Fix Configuration → Usage tab showing `0` across all 5 counters by falling back to live `cards`/`sales`/`jobs` counts in `usageStats.ts`.
- [x] Standardize `/binders` and `/transactions` KPI strips to match Dashboard's 4-column desktop row (already `lg:grid-cols-4`, added `.toLocaleString()` formatting).
- [x] Widen `/collection` `CARD` column (`lg:max-w-[240px] xl:max-w-[320px] 2xl:max-w-[380px]`) to eliminate excessive truncation at 1440px.
- [x] Sanity-check extreme outlier `price_pop` percentages (`MAX_PLAUSIBLE_SPIKE_PCT = 1000` in `notifications.ts`).
- [x] Remove unnecessary initial 150ms debounce on `SetCatalogManager` catalog tab load.

### Phase 100: Remove Offline-Only Set Catalog UI — *Completed*
- [x] Removed the manual **Catalog** tab from `SettingsView.tsx` and deleted orphaned offline-management components (`SetCatalogManager.tsx`, `CustomSetForm.tsx`, `SetChecklistPreview.tsx`, `SetCatalogManager.test.tsx`).
- [x] Preserved backend `catalog_sets` / `catalog_cards` tables, `GET /api/catalog/sets` & `GET /api/catalog/sets/cards`, and automatic background learning (`learnCardIntoCatalog`) for Add Card autocomplete, scanning, and image lookup.

### Phase 101: Dashboard Visuals (Cash Flow & Price Tiers) — *Completed*
- [x] Add `buildDashboardAnalytics` helper (`src/lib/dashboardAnalytics.ts`) computing 12-month **Spent vs. Sold Cash Flow** and **Vault Value by Price Tier** (`$0–$10`, `$10–$50`, `$50–$100`, `$100–$500`, `$500+`).
- [x] Add **Hobby Cash Flow** monthly SVG bar chart and **Value by Price Tier** horizontal bar chart side-by-side on Dashboard (`OverviewView`).
- [x] Verified dashed **cost-basis line** is already rendered on `PortfolioHistoryChart`.

### Phase 102: Reports Page Core (`/reports`) — *Completed*
- [x] Add **Reports** route (`/reports`, `ReportsView`) and left sidebar link (`FileBarChart2`) in `AppShell.tsx`.
- [x] **Annual Cash Flow & Tax Summary** report (year filter, purchased/proceeds/cost sold/realized P&L totals, itemized sales table, CSV export).
- [x] **Insurance / Replacement Value** report (threshold filter, card/set/condition/grade/cert/location/value table, grand total + date stamp, Print/PDF & CSV export).

### Phase 103: Reports Analytics & Cleanup — *Completed*
- [x] **Strategy & Category ROI Scorecard** tab (grouped by Game/Sport, Binder/Vault, and `buyThesis`).
- [x] **Duplicates & Consolidation** tab (multiple copies/rows sorted by excess value with storage locations).
- [x] **Vault Health & Missing Data Audit** tab (missing artwork, unknown cost basis, `$0` market value, stale syncs >30d with direct links to fix).

### Phase 104: Audit Cleanup, Status Rationalization & Scale Polish
- [x] **Remove `wanted` ("Want List") Status:** Dropped `wanted` from `CARD_STATUSES`, `NON_OWNED_STATUSES`, `schema.ts`, UI selectors/filters, and MCP tool schema, migrating existing `wanted` rows to `vaulted` on startup (`src/db/index.ts`); rebuild full Want List feature later if desired.
- [x] **First-Run Setup Gate on `/reports`:** Added `getUserOnboardingState()` check in `src/app/reports/page.tsx` matching `/data` and other primary routes.
- [x] **Annual Cash Flow / Tax Summary Sold-Card Purchases:** Computed server-side `purchasesByYear` in `src/app/reports/page.tsx` combining remaining owned inventory cost basis and sold units' cost basis (attributed to card purchase year).
- [x] **CSV Export Scope Toggle:** Added **"Include sold (archived) cards"** toggle on `/data` (`DataSyncView.tsx`) backed by `GET /api/export/csv?includeSold=true`.
- [x] **Remove Retired CLIP Remnants:** Dropped `catalog_card_embeddings` table (`drizzle/0023_rich_selene.sql`) and removed `clip_preindex` job type from `src/db/schema.ts`, `src/lib/jobQueue.ts`, `src/lib/pollJob.ts`, `src/components/SyncStatusIndicator.tsx`, `pollJob.test.ts`, and `jobQueue.test.ts`.
- [x] **Configurable Image & Pricing Confidence Thresholds (`80%` default):** Lowered default image auto-fill confidence from `85%` to `80%` and added `image_confidence_threshold` (`50–100%`) + `pricing_min_confidence` (`low`/`medium`/`high`) controls in Configuration → Pricing (`PricingPreferencesSection.tsx`, `settings.ts`, `validation.ts`, `rollup.ts`, `priceSync.ts`, `/api/jobs`).
- [x] **Sync `docs/ARCHITECTURE.md`:** Removed stale references (`Net Liquidation toggle`, `SetCompletionPanel`, `Sales Ledger` on `/collection`, `SetCatalogManager` / `Price Sync` on `/data`, `catalog_card_embeddings`, `decks`) and added `/reports` and `/transactions` to the UI Routes table.
- [x] **Align Sidebar/Route/Component Naming:** Reviewed — keeping `/data` and `/notifications` URLs stable to avoid breaking bookmarks/links; UI labels already standardized (`Import & Backup`, `Alerts`).
- [x] **Server-Side CSV Export & `/reports` Aggregates:** Replaced full-table `cards` RSC serialization in `src/app/data/page.tsx` with `GET /api/export/csv` + `COUNT(*)` and added server-side `purchasesByYear` on `/reports`.
- [x] **Decompose Largest Source Files & Deduplicate Helpers (Phase 105):** Extracted `src/lib/format.ts` (`toUtcDateKey`, `buildCollectionNameMap`), exported `escapeCsvCell` / `rowsToCsv` from `src/lib/csv.ts`, and split `images/scoring.ts` (from `resolver.ts`), `notifications/NotificationRows.tsx` (from `NotificationsView.tsx`, 810 → 523 lines), `pricing/tcgcsv.ts` (from `tcgSources.ts`, 658 → 380 lines), `notificationLifecycle.ts` (from `notifications.ts`, 632 → 485 lines), and `SyncJobRow.tsx` (from `SyncStatusIndicator.tsx`, 556 → 438 lines).

### Phase 106: Complexity Hotspots & Pure Helpers
- [x] **Add `safeJsonParse` & Decompose `resolveCardValuation` (`src/lib/format.ts`, `src/lib/pricing/engine.ts`, `tcgcsv.ts`):** Extracted `readCachedValuation`, `resolveTcgValuation`, and `resolveSportsValuation` out of the 266-line `resolveCardValuation` function and replaced silent cache `JSON.parse` `try/catch` blocks with `safeJsonParse`.
- [x] **Decompose `buildCardSignalNotifications` (`src/lib/notifications.ts`):** Split the 274-line signal builder into pure helpers (`buildPricePopAlerts`, `buildAthAndDropAlerts`, `buildHygieneAlerts`).
- [ ] **Future Complexity Refactors *(deferred — not needed now; do only when modifying these flows)*:** Collapse `useCardForm`'s ~25 `useState` hooks into a single `CardFormValues` state object; split `useBatchScanQueue` from `useScannerPipeline`; split `useBulkSelection` from `useCollectionState`; group `src/mcp/tools.ts` into read/write registrars.
- [x] **Review All Card Statuses & Card Flows:** Removed `wanted` in Phase 104A; audited remaining statuses (`vaulted` default owned, `sold` archives to `sales` + `/transactions`, `for_trade` powers MCP `build_trade_bundle`, `listed` tracks active listings separately from market `listedPriceCents`), `deck_play` buy thesis (kept as optional thesis tag), and legacy `gemini_api_key`/`openai_api_key` keys (kept as active env/DB fallbacks in `visionProviders.ts`). Monitor `@esbuild-kit/*` deprecation until `drizzle-kit` upgrades.

### Phase 107: Auto-Capture Card Scanner & SearXNG Fallback — *Completed*
- [x] **Pure Frame-Analysis Helper (`src/components/scanner/autoCapture.ts`):** Added luminance, motion stability, Laplacian-variance sharpness/focus, and brightness/glare classification with live placement/focus/lighting guidance copy (`autoCapture.test.ts`).
- [x] **Auto-Capture Loop & SearXNG Fallback (`useAutoCapture.ts`, `useScannerPipeline.ts`, `WebcamScannerModal.tsx`):** Default-on **Auto-Capture** toggle (paused in Batch Mode/match picker/errors), strictly local waterfall (**slab barcode → OCR → `/api/scan/matches` → SearXNG `POST /api/pricing/identify` fallback**, Vision AI strictly manual), emerald match flash before auto-closing into `AddEditCardModal`, and `"Card not auto-recognized"` retry backoff.
- [x] **Post-Save "Scan Another Card" Loop (`AddEditCardModal.tsx`, `useCardForm.ts`, `AppShell.tsx`):** Added `fromScanner` + post-save confirmation dialog offering **Scan Another Card** (re-opens camera immediately) or **Done** (`AddEditCardModal.test.tsx`).
- [x] **Gold-Frame Webcam Crop, Multi-Line OCR Matching & Vision AI Notice (`useScannerPipeline.ts`, `scanner.ts`, `WebcamScannerModal.tsx`, `scripts/benchmark-scan-searxng.ts`):** Cropped webcam frames strictly to the centered gold card guide (+4% margin), added `extractOcrCandidateQueries()` stripping stray 1-char speckles for multi-line catalog/SearXNG lookup, added Vision AI tip when disabled, and saved the reusable 200-card SearXNG real-photo benchmark (`pnpm test:scan:web`).
- [x] **SearXNG Throttling Circuit Breaker & Scanner Identify Contract Fix (`webSearch.ts`, `disambiguate.ts`, `useScannerPipeline.ts`, `/api/scan/matches`):** Fixed `POST /api/pricing/identify` ↔ scanner contract (`candidates[]` top-5 ranked matches + backwards-compatible `match` + unquoted retry on 0 results), enabled `paced: true` with per-host exponential cooldown (`30s–300s`) on HTTP `429`/CAPTCHA/suspended responses, added client-side failed-query dedupe and cooldown feedback, removed duplicate MTG Scryfall pre-query, and added `year`/`setName`/`cardNumber` hint ranking to `/api/scan/matches`.

### Phase 108: Lightweight `dHash`/`pHash` Visual Matcher *(Queued)*
- [ ] **Pure Perceptual Hasher (`src/lib/images/perceptualHash.ts`):** Compute 64-bit `dHash` using `sharp` (0 new dependencies) + `hammingDistanceHex(a, b)` with Vitest coverage.
- [ ] **Schema Column (`image_dhash`):** Add nullable `image_dhash TEXT` (16-char hex) to `cards` and `catalog_cards` (`pnpm db:generate`).
- [ ] **Lazy Indexing:** Compute & persist `image_dhash` when cards receive artwork or local photos, plus an optional background job for existing `catalog_cards` thumbnails.
- [ ] **Scanner Integration (`POST /api/scan/phash`):** Match the gold-frame crop alongside OCR (Hamming distance `<= 8` auto-capture match; `<= 16` feeds Top Matches picker; falls back cleanly to OCR / SearXNG / manual Vision AI).

### Phase 109: Inline Collection Qty & Cost Editing with Undo — *Completed*
- [x] **Staged Inline Qty & Cost Editing (`CollectionTable.tsx`):** Made quantity keyboard-editable (`− [ input ] +`) and cost click-to-edit (`$`) with `Each | Total` toggle, live per-card preview, and stable row order; staged both `−`/`+` clicks and typed edits behind compact inline `✓` / `✕` icon buttons (`Enter` saves, `Escape` cancels, amber dirty ring).
- [x] **8-Second One-Click Undo Toast (`useCollectionState.ts`, `CollectionView.tsx`):** Restores exact prior `quantity`, `costBasisCents`, and `costBasisSource` via `PATCH /api/cards/[id]`.
- [x] **Usage Telemetry (`usageConstants.ts`, `usageStats.ts`, `PATCH /api/cards/[id]`):** Added `inline_qty_edit` and `inline_cost_edit` counters via `X-Waxly-Edit-Source` header so adoption shows up in Configuration → Usage (`CollectionView.test.tsx`).

### Phase 110: Bug Hunt & Regression Guardrails — *Completed*
- [x] **Fix Broken `AddEditCardModal` Sell Contract (`useCardForm.ts`):** Changed `quantitySold` → `quantity` (typed via `z.input<typeof sellCardSchema>`) so marking a card `Sold` inside the edit modal succeeds instead of returning `400`.
- [x] **Safe Dollar Parsing Across UI (`portfolio.ts`, `AddEditCardModal.tsx`, `CollectionTable.tsx`, `useCardForm.ts`, `CardSalesSection.tsx`, `GradingEvCalculator.tsx`):** Added `tryParseDollarsToCents()`, removed all throwing `parseDollarsToCents()` calls from `src/components/`, and moved sale input validation inside `handleConfirmSale` error handling.
- [x] **Rate-Limit UX, Label Cleanup & `safeJsonParse` (`useCardForm.ts`, `useScannerPipeline.ts`, `WebcamScannerModal.tsx`, `usageStats.ts`, `cardConstants.ts`, `csv.ts`, `pollJob.ts`):** Typed `/api/pricing/identify` with `DisambiguateCardResponse`, surfaced SearXNG cooldown seconds in `AddEditCardModal`, updated `"Use/Match Sold Value"` → `"Market Value"`, and migrated remaining raw `JSON.parse` helpers to `safeJsonParse`.
- [x] **Guardrail Test & E2E Spec (`src/lib/__tests__/uiSafetyGuardrails.test.ts`, `e2e/inline-edit-and-sell.spec.ts`):** Automated checks blocking raw `parseDollarsToCents()` calls, `quantitySold`, and stale `"Sold Value"` button labels in `src/components/`, plus Playwright E2E coverage for inline editing and the edit-modal sell flow.

### Phase 111: Backend Data Integrity & Multi-User Isolation Hardening — *Completed*
- [x] **Scoped Snapshot Delete (`portfolioHistory.ts`):** Eliminated unscoped `DELETE` on `portfolio_daily_snapshots` when `userId` is empty.
- [x] **Block `status: "sold"` Bypass (`POST /api/cards/bulk`, `PATCH /api/cards/[id]`):** Reject direct transitions to `"sold"` with `400` so all sales flow through `POST /api/cards/[id]/sell` (`cards.route.test.ts`).
- [x] **Defense-in-Depth & Fee Clamping (`cards/[id]/route.ts`, `cards/[id]/photo/route.ts`, `reportsAnalytics.ts`):** Added `userId` scoping directly on `UPDATE ... WHERE` clauses and clamped `feesCents`/`shippingCents` with `Math.max(0, ...)`.

### Phase 112: Duplicate Merging, Variant Identity & Weighted Cost Basis — *Completed*
- [x] **Variant-Aware Duplicate Key (`duplicates.ts`):** Included `finish` (treating `nonfoil` and omitted equally), `parallel`, `gradeCompany`, `gradeValue`, and `certNumber` so PSA 9/10, Foil/Non-foil, and parallel variants never silently merge.
- [x] **Weighted Average Cost Basis & Market Value Fill (`duplicates.ts`, `cardMutations.ts`, `/api/import/csv`):** Added `computeWeightedUnitCostCents()` so merging duplicates blends purchase prices instead of dropping incoming cost, upgrades `"unknown"` cost source, and fills `$0` market value / updates in-memory `athCents`.
- [x] **Pagination `NaN` Guard (`GET /api/cards`):** Clamped non-numeric `limit`/`offset` query params to `0` (`duplicates.test.ts`).

### Phase 113: Accurate `preserved` Sync Status Reporting — *Completed*
- [x] **Fix `priceSync.ts` Double-Counting & Return Status (`src/lib/priceSync.ts`):** Counted `lowConfidencePreserved` rows under `skipped` instead of `updated` in `runDailyPriceSync()`, and returned `{ status: "preserved", marketValueCents: card.marketValueCents }` from `syncSingleCardPrice()` when baseline price is kept.

### Phase 114: `priceSync.ts` Production-Readiness Refactor — *Completed*
- [x] **Modular Pipeline Decomposition (`src/lib/priceSync.ts`):** Extracted `buildSyncDedupeKey`, `loadEligibleCards`, `partitionCardsForSync`, `resolveUniqueValuations`, `cardScope`, and `sanitizeErrorMessage`.
- [x] **Variant-Safe Cross-Chunk Dedupe Cache:** Keyed `priceCache` on `year`, `parallel`, `variation`, `subset`, `serialNumber`, `language`, `gradeCompany`, and `gradeValue` (shared across chunks) so PSA 9/10 and parallel variants never collide and duplicates across chunk boundaries look up once.
- [x] **Tenant Isolation, SQL Filtering & Clean Cancellation:** Enforced `userId` scoping on `syncSingleCardPrice` and all `UPDATE` clauses, filtered `ne(cards.status, "sold")` in SQL, skipped compaction/notifications on cancelled jobs (prefixing summary with `"Cancelled: "`), and truncated/normalized upstream error strings.
- [x] **5 Critical Regression Tests (`src/lib/__tests__/priceSync.test.ts`):** Covered variant key separation, cross-tenant `userId` rejection, cancellation behavior, cross-chunk deduplication, and error sanitization.

### Phase 115: Vault Backup & Restore Security/Integrity Hardening — *Completed*
- [x] **Mandatory Tenant Scoping (`src/lib/backup.ts`):** Required `userId` in `exportVaultBackup` and `restoreVaultBackup`, scoped restored `portfolioDailySnapshots` and `appSettings` to `userId`, validated `searxng_url` (`http(s)`), and dropped cross-tenant `priceSnapshots`.
- [x] **Promoted Columns, Dangling FKs & Round-Trip Fidelity (`src/lib/backup.ts`, `backup.test.ts`):** Populated promoted `cards` columns via `extractPromotedCardColumns()`, nulled missing `collectionId`/`cardId` references instead of failing FK constraints, migrated legacy `"wanted"` status to `"vaulted"`, preserved `sales.buyThesis`, and returned actual inserted `res.changes` counts.

### Phase 116: Atomic Sales Domain Hardening — *Completed*
- [x] **Domain Errors, Input Guards & In-Transaction `userId` Scoping (`src/lib/sales.ts`):** Added typed `SaleDomainError` codes (`CARD_NOT_FOUND`, `SALE_NOT_FOUND`, `INVALID_SALE_INPUT`, `CARD_ALREADY_SOLD`, `INSUFFICIENT_INVENTORY`), validated positive integer quantity and non-negative money, guarded against selling already-archived cards, prioritized promoted `cards.buyThesis` column, and scoped reads/updates/deletes by `userId` inside transactions.
- [x] **Thin Route & MCP Callers (`api/cards/[id]/sell`, `api/sales/[id]`, `src/mcp/tools.ts`, `sales.test.ts`):** Passed `userId` directly into `recordCardSale`/`undoCardSale`, dropped redundant pre-checks, replaced string-prefix error matching with `SaleDomainError`, and added cross-tenant, validation, and promoted `buyThesis` tests.

### Phase 117: Job Queue & Per-User Scheduled Sync Hardening — *Completed*
- [x] **Hardened Job Queue (`src/lib/jobQueue.ts`, `jobQueue.test.ts`):** Removed hardcoded `"waxly-test-user"` default, required `userId` on `createJob`/`pruneOldJobs`, added `recoverStaleJobs()` and `pruneOldJobs()`, clamped `progress`/`total`, sanitized errors, and guarded `JSON.stringify` against circular objects.
- [x] **Per-User Scheduled Sync (`src/instrumentation.ts`):** Read `daily_price_sync_enabled`, `last_price_sync_at`, and `last_price_sync_summary` per user (`u.id`) instead of globally, added in-process overlap lock (`__waxlyDailySyncRunning`), wired `recoverStaleJobs()` on boot, passed cooperative `shouldCancel`, and pruned old terminal jobs after sync.

### Phase 118: Auth Secret Logging, Atomic Photos & Health Endpoint Hardening — *Completed*
- [x] **Loud Ephemeral Secret Warning (`src/lib/betterAuth.ts`):** Emitted `console.error` when `.auth-secret` cannot be read/persisted in production instead of silently rotating sessions.
- [x] **Atomic Extension-Validated Photo Writes (`src/lib/photos.ts`, `photos.test.ts`):** Validated `ext` against `Object.hasOwn(PHOTO_EXT_TO_MIME, ...)` and wrote via temp file + atomic `renameSync` before deleting old extensions.
- [x] **Minimal Resilient Healthcheck (`src/app/api/health/route.ts`):** Removed unauthenticated `cardCount` leakage and returned `{ ok: false }` (`503`) with `logger.error` on DB failure.

### Phase 119: Logger Serialization/Rotation, MCP Write Throttling & Photo Serving — *Completed*
- [x] **Resilient Rotating Logger (`src/lib/logger.ts`, `logger.test.ts`):** Serialized `Error` `name`/`message`/`stack`, guarded circular `meta` from throwing inside `catch` blocks, and added single-backup 5 MB rotation (`.1`).
- [x] **Throttled MCP `lastUsedAt` Writes (`src/lib/mcpAuth.ts`):** Skipped SQLite `UPDATE` when `lastUsedAt` was updated within the last 60s to avoid write-lock contention on read-only tool bursts.
- [x] **Hardened Photo `GET` (`src/app/api/cards/[id]/photo/route.ts`):** Wrapped `readFileSync` in `try/catch` (returning `404` on race) and added `X-Content-Type-Options: nosniff`.

### Phase 120: CSV Formula Neutralization, `withAuth` Logging & `http` Timeout Guard — *Completed*
- [x] **CSV Formula Injection Protection (`src/lib/csv.ts`, `csv.test.ts`):** Neutralized leading `[=+\-@\t\r]` formula strings in `escapeCsvCell()` while preserving plain numeric literals (e.g., `"-12.50"`).
- [x] **No Silent `500`s (`src/lib/authContext.ts`):** Defaulted missing `logTag` in `withAuth()` to `"api/untagged"` so unexpected errors always log.
- [x] **Safe Timeout Bounds (`src/lib/http.ts`):** Clamped `0`/negative/`NaN` `timeoutMs` values to `DEFAULT_UPSTREAM_TIMEOUT_MS` before calling `AbortSignal.timeout`.

### Phase 121: Config Cleanup, Global Error Boundary & Single-Scan Reports — *Completed*
- [x] **Remove Retired Native Packages (`next.config.ts`):** Dropped dead `@huggingface/transformers` and `onnxruntime-node` entries from `serverExternalPackages`.
- [x] **Root Error Boundary (`src/app/global-error.tsx`, `globalError.test.tsx`):** Added root-level fallback showing optional error digest and a recovery button.
- [x] **Single-Scan `/reports` Query (`src/app/reports/page.tsx`):** Loaded user cards once and partitioned owned cards in memory via `Set(NON_OWNED_STATUSES)` instead of querying `cards` twice.

### Phase 122: Runtime Upstream JSON Guards (`readJsonSafe`) — *Completed*
- [x] **Shared `readJsonSafe` Helper (`src/lib/http.ts`, `http.test.ts`):** Returns `null` on invalid JSON, HTML `200` error pages, or non-object JSON payloads instead of throwing `SyntaxError`.
- [x] **Upstream Callers Hardened (`webSearch.ts`, `scryfall.ts`, `pokemonCatalog.ts`, `tcgcsv.ts`):** Adopted `readJsonSafe` + `Array.isArray` guards with malformed-JSON regression tests in `webSearch.test.ts`.

### Phase 123: Net Sale Cash Flow, Settings Test JSON Guard & MTGJSON Date Sort — *Completed*
- [x] **Net Proceeds in Dashboard Cash Flow (`dashboardAnalytics.ts`, `dashboardAnalytics.test.ts`):** Subtracted actual realized `feesCents` and `shippingCents` on completed sales so Dashboard matches `/transactions` and `/reports`.
- [x] **Safe SearXNG Test Parsing (`api/settings/test/route.ts`):** Adopted `readJsonSafe()` so HTML `200` / malformed JSON returns a clean `502` validation message.
- [x] **Chronological MTGJSON Lookup (`src/lib/pricing/tcgSources.ts`):** Sorted vendor ISO date keys before picking the latest non-zero retail price.

### Phase 124: Bulk Sync, Duplicate Identity, Promoted Columns & Scan JSON Fixes — *Completed*
- [x] **Bulk Sync `preserved` Accounting (`api/cards/bulk/route.ts`, `route.test.ts`):** Counted low-confidence `"preserved"` sync results separately instead of falling into `errors++`.
- [x] **UI Duplicate Merge & Variant Identity (`useCardForm.ts`):** Passed variant fields (`finish`, `parallel`, `gradeCompany`, `gradeValue`, `certNumber`) to `findMatchingCard()`, applied `computeWeightedUnitCostCents()` on merge, upgraded `"unknown"` cost source, and preserved existing market value when input is `$0.00`.
- [x] **Promoted Column Fallbacks (`useCardForm.ts`, `ReportsView.tsx`):** Read `gradeCompany`, `gradeValue`, `certNumber`, and `buyThesis` from promoted SQLite columns before falling back to `attributes` JSON.
- [x] **Variant-Aware Reports Duplicates (`reportsAnalytics.ts`, `reportsAnalytics.test.ts`):** Reused `buildCardIdentityKey()` (omitting `collectionId`) so distinct finishes/grades aren't lumped together while keeping cross-binder duplicates grouped.
- [x] **Vision AI JSON Extraction & Safe Errors (`api/scan/analyze/route.ts`):** Extracted JSON from prose-wrapped fences/braces, logged raw failures via `logger.error`, and returned a clean `502` message.
- [x] **Fee/Shipping Clamping Consistency (`ReportsView.tsx`, `transactionsQuery.ts`, `transactionsQuery.test.ts`):** Clamped negative `feesCents`/`shippingCents` to `0` in Tax CSV export, Reports table, and Transactions SQL.

### Phase 125: P5 Fixes — Security, Tenant Isolation & Data Duplication — *Completed*
- [x] **Cross-User `collectionId` Validation (`cardMutations.ts`, `api/cards/route.ts`, `api/cards/[id]/route.ts`, `api/cards/bulk/route.ts`, `mcp/tools.ts`):** Verify non-null `collectionId` belongs to `userId` before inserting/updating cards; return `400` on invalid/foreign IDs.
- [x] **SSRF & Error Leakage Guard (`api/settings/test/route.ts`):** Block cloud metadata (`169.254.0.0/16`, `metadata.google.internal`), `0.0.0.0`, `fe80::`, and redirects (`redirect: "error"`), and avoid leaking raw `err.message`.
- [x] **Sign-Out Cache Reset (`AppShell.tsx`, `notificationsClient.ts`):** Clear module-level notification and `cachedNeedsSetup` caches on sign-out so User B never sees User A's alerts.
- [x] **Idempotent Batch Scan Commit (`useScannerPipeline.ts`):** Remove each saved card from `scanQueue` as soon as its `POST /api/cards` succeeds so retries after partial failure never duplicate earlier cards.

### Phase 126: P4 Fixes — Pricing, Money Math & Custom Set Isolation — *Completed*
- [x] **Graded TCG Slab Pricing (`pricing/engine.ts`):** Do not treat raw NM catalog prices as `high`-confidence valuations for `GRADED` MTG/Pokémon/Yu-Gi-Oh! slabs; fall through to comp/cross-grade lookup.
- [x] **TCGCSV Pokémon Foil/Holo Matching (`pricing/tcgcsv.ts`):** Match `Holofoil`, `Reverse Holofoil`, `1st Edition Holofoil`, and MTG `Etched` subTypes instead of only `"Foil"`.
- [x] **Net Fees/Shipping in Thesis ROI (`digest.ts`):** Subtract `feesCents` and `shippingCents` (clamped `>= 0`) in `calculateThesisRoi()`.
- [x] **Consistent Category P&L (`portfolio.ts`):** Align `byCategory[*].gainLossCents` with tracked-cost `unrealizedGainLossCents`.
- [x] **Consistent Binder Gain/Loss (`BindersView.tsx`):** Use `trackedMarketCents - trackedCostCents` in Grid view and Gain/Loss sorting.
- [x] **Grading EV Input Validation (`GradingEvCalculator.tsx`):** Surface inline validation error instead of silently coercing invalid dollar inputs to `$0.00`.
- [x] **Custom Set Ownership Scoping (`api/catalog/sets/route.ts`, `catalog/queries.ts`):** Tag custom sets with owner in `sourceUrl` and reject cross-user overwrite/delete (`403`).

### Phase 127: P3 Fixes — Flows, Error Handling & Snapshot Compaction — *Completed*
- [x] **Explicit `vision_ai_provider = "none"` (`visionProviders.ts`):** Stop falling through to legacy/env keys when user explicitly selects `"none"`.
- [x] **Idempotent Snapshot Compaction (`pricing/rollup.ts`):** Preload existing `weekly`/`monthly` keys into `keptWeeklyKeys`/`keptMonthlyKeys` to prevent duplicate rows.
- [x] **Yu-Gi-Oh! Duplicate Catalog IDs (`catalog/syncProviders.ts`):** Dedupe `mappedCards` by `id` before transactional insert so duplicate YGOPRODeck rows don't roll back set install.
- [x] **Strict Integer Pagination (`transactionsQuery.ts`):** Guard `offset` with `Number.isFinite` and `Math.trunc` both `limit` and `offset`.
- [x] **ATH Alert Prior Peak Label (`notifications.ts`):** Clarified standalone ATH notification title/message to reflect the prior 30-day snapshot peak accurately.
- [x] **Aligned `stale_sync` Semantics (`notifications.ts` vs `hygiene.ts`):** Consistently include never-synced cards (`lastPriceSyncAt === null`) as stale.
- [x] **Undo Sale Error Handling (`TransactionsView.tsx`):** Handled rejections in `onDeleteSale` instead of leaving unhandled promise rejections.
- [x] **Strict Sale Quantity Validation (`CardSalesSection.tsx`):** Reject `0`/negative/fractional quantities instead of coercing silently.
- [x] **Inline Edit Rollback (`useCollectionState.ts`):** Roll back optimistic state on fetch failure or non-OK response.
- [x] **Merge-Only CSV Import Button (`CsvImportModal.tsx`):** Trigger `onImported()` / show `"Done"` when `merged > 0` even if `imported === 0`.
- [x] **Clear Vision AI Key Resets Provider (`VisionAiKeysCard.tsx`):** Call `setProvider("none")` when clearing key.
- [x] **Binder Delete Error Feedback (`BindersView.tsx`):** Show error banner on failed `DELETE /api/collections/[id]`.

### Phase 128: P2 & P1 Fixes — Cache Keys, SSRF, Races, Hydration & Minor — *Completed*
- [x] **Price Cache Key Variants (`pricing/engine.ts`):** Included `language`, `setCode`, and `externalId` in `buildCacheKey`.
- [ ] **MTGJSON Cache Key Printing (`pricing/tcgSources.ts`):** Optional follow-up — include set/printing when MTGJSON ingestion becomes printing-scoped.
- [x] **Transactional Duplicate Check (`cardMutations.ts`):** Moved duplicate lookup inside `db.transaction(...)` to eliminate TOCTOU race.
- [x] **Preserve `"pulled"` Cost Source (`api/cards/[id]/route.ts`):** Keep existing `"pulled"` source when `costBasisCents: 0` is sent without explicit `costBasisSource`.
- [x] **Complete SSRF Validators (`externalNotifications.ts`, `images/resolver.ts`):** Block `0.0.0.0`, `::`, `169.254.0.0/16`, IPv6 ULA/link-local, and IPv4-mapped IPv6 literals.
- [x] **Hostname-Based Trusted Host Check (`pricing/disambiguate.ts`):** Parse URL hostname instead of `url.includes(host)`.
- [x] **Empty Vault Today Snapshot Cleanup (`portfolioHistory.ts`):** Delete today's snapshot row when `cardCount === 0`.
- [x] **SSR Hydration Safety (`TransactionsView.tsx`, `SalesLedgerPanel.tsx`, `PricingPreferencesSection.tsx`, `McpTokensSection.tsx`):** Added `suppressHydrationWarning` and `useSyncExternalStore` for `window.location.origin`.
- [x] **Webcam Unmount Guard (`useWebcamStream.ts`):** Check `if (cancelled) return;` after `await videoRef.current.play()`.
- [x] **Reset `SoldCardDetailDrawer` on `sale` Change (`SoldCardDetailDrawer.tsx`):** Clear stale card/snapshots/error when `sale.cardId` changes.
- [x] **Accurate Batch Queue Status (`useScannerPipeline.ts`):** Read `next.length` inside `setScanQueue` updater instead of stale closure `scanQueue.length + 1`.

### Phase 129: P5 Fixes — Catalog Wipe Guard & Proxy Host Validation — *Completed*
- [x] **Prevent Overwriting Official/Unowned Sets (`catalog/queries.ts`, `api/catalog/sets/route.ts`):** Reject `create-custom` when targeting an official set (`!existing.isCustom`) or another user's custom set; require matching owner on custom set deletion; return `403` on permission conflicts.
- [x] **Gate `X-Forwarded-Host` in `resolveTrustedOrigins` (`betterAuth.ts`):** Only trust `x-forwarded-host` when `TRUSTED_PROXY_HEADERS === "true"` or `baseURL` is `https://`.

### Phase 130: P4 Fixes — CSV Round-Trip, Variant Matching & Vision AI Settings — *Completed*
- [x] **Preserve MTG/Pokémon Grading & Parallel on CSV Import (`csv.ts`):** Keep `gradeCompany`, `gradeValue`, and `parallel` for all categories.
- [x] **RFC-4180 Multiline Quoted CSV Support (`csv.ts`):** Parse records respecting quotes across newlines instead of splitting on `\n` first.
- [x] **Dashboard Duplicate Variant Preservation (`app/page.tsx`):** Avoid false-positive variant merge prompts from `slimCards` stripping `attributes`.
- [x] **Batch Scan Preview Variants & Status (`api/scan/preview/route.ts`):** Select `cards.attributes`, `gradeCompany`, `gradeValue`, `certNumber`, and exclude `NON_OWNED_STATUSES`.
- [x] **Vision AI Provider Persistence (`VisionAiKeysCard.tsx`):** Respect explicit `"none"` on reload and preserve saved `model`/`baseUrl` when switching dropdown back.

### Phase 131: P3 Fixes — Backup Image URLs, Scanner Pure Updaters & Alerts — *Completed*
- [x] **Include `imageUrl` in `vaultBackupSchema` (`backup.ts`):** Prevent stripping column-only `cards.imageUrl` on restore.
- [x] **Pure `setScanQueue` Updater (`useScannerPipeline.ts`):** Call `onStatus(...)` outside `setScanQueue` updater using a queue ref.
- [x] **Vision AI `categoryHint` & Match Enrichment (`api/scan/analyze/route.ts`, `useScannerPipeline.ts`):** Pass `categoryHint` into prompt and run `lookupDraftMatches` after AI scan.
- [x] **Cancel Guard After Auto-Scan Delay (`useScannerPipeline.ts`):** Skip `deliverScannedDraft` if scanner modal unmounted/cancelled during the 350ms delay.
- [x] **Card-Scoped Notifications Tab (`NotificationsView.tsx`):** Default to matching tab / `"read"` when `?cardId=` has no unread alerts.
- [x] **Dedupe Partial-Sale Refresh (`CardDetailDrawer.tsx`):** Avoid firing `refreshCards()` twice on partial sale.

### Phase 132: P2 Fixes — Drawer Reset, TCGCSV SubTypes & Batch Resilience — *Completed*
- [x] **Synchronous `SoldCardDetailDrawer` Reset (`SoldCardDetailDrawer.tsx`):** Key inner state by `sale.id` instead of microtask `Promise.resolve().then(...)`.
- [x] **TCGCSV Nonfoil/Foil SubType Ranking (`pricing/tcgcsv.ts`):** Properly match `"Normal"`/`"Unlimited"` for `nonfoil` and prefer `"Holofoil"` over `"Reverse Holofoil"` for Pokémon `foil`.
- [x] **Persist `preGrade` & `finish` on Batch Commit (`useScannerPipeline.ts`):** Include `preGrade` in `buildCardAttributes`.
- [x] **Per-File Fault Isolation in `handleBatchFiles` (`useScannerPipeline.ts`):** Catch errors per image so one bad file doesn't abort the entire batch.

### Phase 133: Third-Pass P3/P2 Polish Fixes — *Completed*
- [x] **Comma-Formatted `$1,000+` JSON Comps (`pricing/sportsSources.ts`):** Allowed thousands commas in `extractCompPricesFromHtml` JSON fast-path regex.
- [x] **Preserve `priceLocked` on CSV Merge (`api/import/csv/route.ts`):** Selected `cards.priceLocked` and skipped overwriting locked `marketValueCents`/`athCents`.
- [x] **Skip Review Flag on Rate-Limited Backfill (`images/backfill.ts`):** Do not write `imageReviewNeeded: true` / bump `updatedAt` when Tier 2 search is rate-limited with no candidate.
- [x] **Ticker Gainer/Loser `null` Tie-Break (`tickerAndAth.ts`):** Avoided `(-Infinity) - (-Infinity)` `NaN` comparator when `deltaPercent` is `null`.
- [x] **Aligned `unknown_cost` Triage (`cardsQuery.ts`):** Matched `portfolioQuery`/`bindersQuery` (`costBasisSource = 'unknown' AND costBasisCents = 0`).
- [x] **Per-Provider `model`/`baseUrl` Drafts (`VisionAiKeysCard.tsx`):** Isolated custom `model`/`baseUrl` per provider when toggling the dropdown.
- [x] **Prefer Priced TCGCSV SubTypes (`pricing/tcgcsv.ts`):** Prevented unpriced `$0` subtypes from overwriting priced subtypes during `pricesByProduct` ranking.
- [x] **Enforce 25 MB Backup Byte Limit (`api/backup/route.ts`):** Checked decoded UTF-8 byte length after reading body so chunked uploads without `Content-Length` cannot bypass the limit.

### Phase 134: Fourth-Pass P3–P1 Edge-Case Polish — *Completed*
- [x] **Cost-Basis SVG Gap Handling (`PortfolioHistoryChart.tsx`):** Skipped `costBasisCents <= 0` points when building `costPath` so the dashed line never overflows below the chart.
- [x] **Custom Category Badge Fallback (`CollectionTable.tsx`):** Added `?? card.category` fallback on `xl+` Category column badge.
- [x] **Key `CatalogSearchBox` by Category (`AddEditCardModal.tsx`):** Keyed `<CatalogSearchBox key={form.category} />` so MTG ↔ Pokémon switches cancel in-flight fetches and clear stale results.
- [x] **Graded MTG eBay Comp Query (`comps.ts`):** Moved `gradeCompany`/`gradeValue` handling outside the non-MTG branch so graded MTG slabs include their grade.
- [x] **Bounded Scryfall `404` Cache (`scryfall.ts`):** Shared `setBoundedScryfallCache()` so `404` misses respect `SCRYFALL_CACHE_MAX_ENTRIES`.
- [x] **Uncategorized Pokémon Scan Fallback (`api/scan/matches/route.ts`):** Enabled `searchPokemonCards` when `!category || category === "pokemon"`.
- [x] **Resilient Job Polling (`pollJob.ts`):** Continued polling until `deadline` on transient network timeouts or non-JSON responses.
- [x] **Safe Upstream Price Parsing (`scryfall.ts`, `pokemonCatalog.ts`):** Switched to `tryParseDollarsToCents` so one malformed price degrades to `null` instead of returning `502`.
- [x] **Multipart Form Error Status (`api/cards/[id]/photo/route.ts`):** Returned `400` instead of `500` when `request.formData()` fails.

### Phase 135: Fifth-Pass P1/P0 Polish — *Completed*
- [x] **Eliminate Delete Empty-Page Flash (`useCollectionState.ts`):** Decremented `page` directly when deleting the last card on page `> 1` instead of calling `refreshCards()` with the stale `safePage`.
- [x] **Unify `stale_sync` Semantics (`reportsAnalytics.ts`):** Included never-synced cards (`!card.lastPriceSyncAt`) in Vault Health audit to match `hygiene.ts`, `notifications.ts`, and `cardsQuery.ts`.

### Phase 136: GitHub Security, Dependabot & CodeQL Fixes — *Completed*
- [x] **Merge Dependabot PRs #31 & #32:** Squashed and merged dev/prod dependency updates with green CI.
- [x] **Patch Dependabot Alert #15 (`minimatch`):** Updated `minimatch` in `pnpm-lock.yaml` (`>=11.0.25`) to fix CPU DoS advisory (`pnpm audit`: 0 vulnerabilities).
- [x] **CodeQL #14 (`images/scoring.ts`):** Replaced `url.includes("psacard.com")` with parsed URL hostname check (`psacard.com` / `.psacard.com`).
- [x] **CodeQL #12 (`pricing/sportsSources.ts`):** Hardened HTML strip regexes for `</script\s*[^>]*>` (and `style`/`header`/`footer`/`nav`).
- [x] **CodeQL #7 (`scanner.ts`):** Replaced `/$^/` identity replacement regex with an explicit `if (cardNumber)` branch.







