# Waxly Architecture (`web-waxly`)

Waxly is a local-first trading card collection & portfolio tracker built on **Next.js 16 (App Router)**, **SQLite (`better-sqlite3` + Drizzle ORM)**, **Better Auth**, and an optional **companion pricing sidecar (`services/waxly-pricer`)**.

---

## 1. UI Routes (`src/app/`)

Every primary route ships with `loading.tsx` (`RouteLoadingSkeleton`) and `error.tsx` (`RouteErrorBoundary`) and verifies the Better Auth session in its Server Component (`src/lib/authContext.ts`), redirecting/rendering `LoginView` when unauthenticated.

| Route | View Component | Purpose |
|---|---|---|
| `/` | `OverviewView` | Portfolio KPIs, Net Liquidation toggle, 45D/90D/1Y/All history chart, 7D/30D Movers, Take-Profit Sell Signals, Vault Hygiene, Weekly Digest |
| `/collection` | `CollectionView` | Server-paginated inventory (`cards_fts` search, filters), bulk actions, Card Detail Drawer (local photo upload, ATH/momentum), Want List, Sales Ledger |
| `/binders` | `BindersView` | Binder/Vault cards, valuation breakdown, and `SetCompletionPanel` (1-click Vault / Want / eBay Comps on missing master-set cards) |
| `/notifications` | `NotificationsView` | Per-user **Notifications Center** (Weekly Reports, Price Pops/Drops, New ATH, Stale Sync, Missing Valuation) with `?cardId=` deep-links |
| `/data` | `DataSyncView` | Full-vault JSON Backup/Restore, `SetCatalogManager` (custom/Pricer set imports), **Price Sync** (`Sync Prices Now`), and CSV Import/Export |
| `/settings` | `SettingsView` | API keys (`The Card API`, `JustTCG`, `Gemini`, `OpenAI`, `PSA`), Custom Pricing Sidecar URL, liquidation fee prefs, connection tests |
| `/login` | `LoginView` | Better Auth email/password sign-in/sign-up + optional Google OAuth |

---

## 2. API Route Map (`src/app/api/`)

All protected routes wrap handlers with `withAuth(handler, routeLabel)` (`src/lib/authContext.ts`), which enforces an authenticated Better Auth session (`401` otherwise), passes `userId`, and logs unhandled errors via `src/lib/logger.ts`.

| Domain | Endpoints | Auth & Notes |
|---|---|---|
| **Auth & Health** | `GET/POST /api/auth/[...all]`, `GET /api/health` | Public (`betterAuth` catch-all; `/api/health` runs lightweight SQLite `SELECT 1` for Docker/Unraid healthcheck) |
| **Cards & Photos** | `GET/POST /api/cards`, `GET/PATCH/DELETE /api/cards/[id]`, `POST /api/cards/bulk`, `POST/GET/DELETE /api/cards/[id]/photo` | `withAuth` + `userId`-scoped; Zod-validated; `bulk` runs in `db.transaction`; photos stored under `data/uploads/` (5 MB cap) |
| **Sales & Sync** | `POST /api/cards/[id]/sell`, `POST /api/cards/[id]/sync`, `GET /api/sales`, `DELETE /api/sales/[id]` | `withAuth` + `userId`-scoped; `sell` atomically inserts `sales` row and archives/decrements owned card |
| **Collections** | `GET/POST /api/collections`, `PATCH/DELETE /api/collections/[id]` | `withAuth` + `userId`-scoped binders, vaults, and decks |
| **Portfolio** | `GET /api/portfolio/history`, `GET /api/portfolio/ticker` | `withAuth` + `userId`-scoped historical snapshots & ticker movers |
| **Import & Backup** | `POST /api/import/csv`, `GET/POST /api/import/csv/presets`, `GET/POST /api/backup` | `withAuth` + `userId`-scoped; `import/csv` & `backup` restore (`replace`/`merge`) run inside `db.transaction` |
| **Catalogs & Sets** | `GET /api/catalog/scryfall`, `GET /api/catalog/pokemon`, `GET /api/catalog/cert`, `GET/POST/DELETE /api/catalog/sets`, `GET /api/catalog/sets/cards`, `GET/POST/DELETE /api/sets` | `withAuth`; Scryfall, Pokémon TCG, PSA/BGS/CGC cert lookup, local set catalog, and tracked master sets |
| **Pricing & Jobs** | `GET /api/pricing/thecardapi`, `POST /api/pricing/sync`, `GET /api/jobs` | `withAuth` + `userId`-scoped; daily/single-card price sync & async background job queue |
| **Notifications** | `GET/PATCH /api/notifications`, `POST /api/notifications/refresh` | `withAuth` + `userId`-scoped persistent alerts (`weekly_digest`, `price_pop`, `price_drop`, `ath_reached`, `stale_sync`, `missing_valuation`) |
| **Scanner** | `POST /api/scan/preprocess`, `POST /api/scan/clip`, `POST /api/scan/clip/preindex`, `GET/POST /api/scan/analyze` | `withAuth`; `sharp` zone crop + Tesseract/ZXing prep, CPU CLIP embeddings (`Xenova/clip-vit-base-patch32`), optional Gemini/OpenAI Vision |
| **Settings** | `GET/PATCH /api/settings`, `POST /api/settings/test` | `withAuth` + `userId`-scoped `app_settings` & upstream provider test |

---

## 3. Data Model (`src/db/schema.ts` & `src/db/index.ts`)

| Table | Purpose & Key Columns |
|---|---|
| `user`, `session`, `account`, `verification` | Better Auth identity tables (`emailVerified`, `token`, OAuth `providerId`, `expiresAt`) |
| `collections` | Per-user binders, vaults, and decks (`userId` `NOT NULL`, `name`, `type`, `description`) |
| `cards` | Inventory rows (`userId` `NOT NULL`, `collectionId`, `category`, `status`, `condition`, `quantity`, integer `costBasisCents` / `marketValueCents`, `priceLocked`, JSON `attributes`, plus promoted indexed columns: `image_url`, `grade_company`, `grade_value`, `cert_number`, `buy_thesis`, and compound `(user_id, status, updated_at)` / `(user_id, category)` indexes) |
| `cards_fts` | SQLite FTS5 virtual table kept in sync via `INSERT`/`UPDATE`/`DELETE` triggers (`src/db/index.ts`) for fast full-text card search |
| `price_snapshots` | Append-only per-card market value history (`cardId`, `marketValueCents`, `source`, `recordedAt`) |
| `sales` | Realized P&L ledger (`userId` `NOT NULL`, `cardId`, `quantity`, `salePriceCents`, `feesCents`, `shippingCents`, `buyThesis`, `platform`) |
| `portfolio_daily_snapshots` | Daily aggregated portfolio value snapshots per user |
| `app_settings` | Per-user key-value store for API keys, liquidation fee config, and tracked master sets |
| `catalog_sets` | Local set directory (`installed`, `isCustom`, `sourceUrl`, `lastSyncedAt`) |
| `catalog_cards` | Local card index per set (`name`, `cardNumber`, `imageUrl`, `marketValueCents`) |
| `catalog_card_embeddings` | Per-card CLIP vector embeddings (`cardId`, `modelId`, raw `Float32Array` `BLOB`) for fast visual matching |
| `jobs` | Background job tracking (`userId` `NOT NULL`, `type`, `status`, `payloadJson`, `resultJson`, `error`) |
| `notifications` | Persistent per-user alerts (`userId` `NOT NULL`, optional `cardId`, `type`, `severity`, `dedupeKey`, `readAt`, `dismissedAt`) with unique `(userId, dedupeKey)` index |

---

## 4. Backend Rules & Invariants

1. **Integer Cents Only:** All money values (`costBasisCents`, `marketValueCents`, `salePriceCents`, `feesCents`, `shippingCents`) are stored and computed in integer cents (`src/lib/portfolio.ts`). Never store floats in SQLite.
2. **Multi-User Isolation:** Every protected API route uses `withAuth` (`src/lib/authContext.ts`), and every query/mutation/export/sync scopes reads and writes by `userId`. `collections.userId`, `cards.userId`, `sales.userId`, and `jobs.userId` are `NOT NULL`.
3. **Owned vs. Non-Owned Statuses:** `NON_OWNED_STATUSES = ["sold", "wanted"]` and `isOwnedCardStatus()` (`src/lib/validation.ts`) exclude `sold` (archived) and `wanted` (Want List) cards from owned portfolio totals, cost basis, binder stats, and set completion while keeping them queryable and price-tracked.
4. **Zod + Promoted Columns + Transactions:** Every API route validates input with Zod (`src/lib/validation.ts`), syncs promoted columns via `extractPromotedCardColumns()`, and wraps multi-row writes (`bulk`, `sell`, `import/csv`, `backup` restore) in `db.transaction(...)`.
5. **Auth Origins & Secret Persistence:** `src/lib/betterAuth.ts` accepts same-host `Host`/`X-Forwarded-Host` origins (for dynamic Docker/Unraid ports) plus `BETTER_AUTH_TRUSTED_ORIGINS`, and auto-persists `.auth-secret` in the DB directory when `BETTER_AUTH_SECRET` is omitted.
6. **SSRF & Upstream Guards:** All `src/lib/` external HTTP clients route through `fetchWithTimeout` (`src/lib/http.ts`, `DEFAULT_UPSTREAM_TIMEOUT_MS = 8_000`), and companion sidecar checklist scraping (`services/waxly-pricer/src/adapters/webChecklists.ts`) enforces `Map`-backed HTTPS origin allowlists, rejects credentials/ports/path traversal, and disables redirects (`redirect: "error"`).

---

## 5. Setup & Environment Notes

### Local Development Commands
```bash
pnpm install
pnpm db:seed   # optional sample vault
pnpm dev       # starts Next.js dev server (http://localhost:3000)
pnpm check     # eslint + tsc --noEmit + root vitest + waxly-pricer check
pnpm build     # production standalone Next.js build
pnpm test:e2e  # Playwright E2E suite (port 3100)
```
When modifying `src/db/schema.ts`, run `pnpm db:generate` to emit a Drizzle migration and preserve `bootstrapLegacyDbIfNeeded` in `src/db/index.ts`.

### Environment Variables (`web-waxly`)
| Variable | Default | Purpose |
|---|---|---|
| `WAXLY_DB_PATH` | `data/waxly.db` | Path to SQLite database file (also determines `.auth-secret` directory) |
| `WAXLY_LOG_PATH` | `data/waxly.log` | Error-first log file path |
| `WAXLY_LOG_LEVEL` | `error` | Logger threshold (`error`, `warn`, `info`, `debug`) |
| `PORT` / `HOSTNAME` | `3000` / `0.0.0.0` | Listening port & bind address for standalone Docker/Unraid runtime |
| `PUID` / `PGID` | `1000` / `1000` | Container user/group ownership applied by `docker-entrypoint.sh` (`gosu`) |
| `BETTER_AUTH_SECRET` | Auto-generated `.auth-secret` | 32+ byte session signing secret |
| `BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` | Request origin | Explicit public base URL when behind a reverse proxy |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Same-host dynamic | Comma-separated additional allowed origins |
| `TRUSTED_PROXY_HEADERS` | `true` for HTTPS | Trust `X-Forwarded-Host` / `X-Forwarded-Proto` headers |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Unset | Enables Google OAuth sign-in when both are set |
| `CUSTOM_PRICING_API_URL` | Unset (`http://waxly-pricer:4000` in Compose) | Fallback pricing sidecar URL if not set in `/settings` |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Unset | Optional Vision AI fallback for `/api/scan/analyze` |
| `PSA_API_TOKEN` | Unset | Optional PSA cert lookup token fallback |

### Companion Pricing Sidecar (`services/waxly-pricer`)
Runs on `PRICER_PORT` (default `4000`) with `PRICER_DB_PATH` (`data/pricer.db`), `PRICER_IMPORTS_DIR`, `PRICER_CACHE_TTL_MS` (default 12h), `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, and `EBAY_SANDBOX`. See [PRICING_SIDECAR.md](file:///Users/luke.augur/git/web-waxly/docs/PRICING_SIDECAR.md) for the full HTTP contract.
