# Waxly Architecture (`web-waxly`)

Waxly is a local-first trading card collection & portfolio tracker built on **Next.js 16 (App Router)**, **SQLite (`better-sqlite3` + Drizzle ORM)**, and **Better Auth**.

---

## 1. UI Routes (`src/app/`)

Every primary route ships with `loading.tsx` (`RouteLoadingSkeleton`) and `error.tsx` (`RouteErrorBoundary`) and verifies the Better Auth session in its Server Component (`src/lib/authContext.ts`), redirecting/rendering `LoginView` when unauthenticated.

| Route | View Component | Purpose |
|---|---|---|
| `/` | `OverviewView` | Portfolio KPIs, 45D/90D/1Y/All history chart, Hobby Cash Flow & Price Tiers, 7D/30D Movers, Sell Signals, Vault Hygiene |
| `/collection` | `CollectionView` | Server-paginated inventory (`cards_fts` search, filters, triage chips), bulk actions, Card Detail Drawer (artwork picker, local photo upload, ATH/momentum, Grading EV) |
| `/binders` | `BindersView` | Binder/Vault/Box cards, search/filter/sort, valuation breakdown |
| `/transactions` | `TransactionsView` | Server-paginated Purchases, Sales Ledger, and net-of-fees Realized P&L |
| `/reports` | `ReportsView` | Annual Cash Flow & Tax Summary, Insurance / Replacement Value, Strategy & Category ROI Scorecard, Duplicates & Consolidation, Vault Health Audit |
| `/notifications` | `NotificationsView` | Per-user **Alerts** center (Weekly Reports, Price Pops/Drops, New ATH, Stale Sync, Missing Valuation) with `?cardId=` deep-links |
| `/data` | `DataSyncView` | **Import & Backup** — CSV Import/Export and full-vault JSON Backup/Restore |
| `/settings` | `SettingsView` | Active games, pricing/image confidence thresholds, optional Vision AI keys, Self-Hosted SearXNG URL, snapshot/daily sync preferences, alert channels, MCP tokens, account linking, usage stats |
| `/login` | `LoginView` | Better Auth email/password sign-in/sign-up + optional Google OAuth |

---

## 2. API Route Map (`src/app/api/`)

All protected routes wrap handlers with `withAuth(handler, routeLabel)` (`src/lib/authContext.ts`), which enforces an authenticated Better Auth session (`401` otherwise), passes `userId`, and logs unhandled errors via `src/lib/logger.ts`.

| Domain | Endpoints | Auth & Notes |
|---|---|---|
| **Auth & Health** | `GET/POST /api/auth/[...all]`, `GET /api/health` | Public (`betterAuth` catch-all; `/api/health` runs lightweight SQLite `SELECT 1` for Docker/Unraid healthcheck) |
| **Cards & Photos** | `GET/POST /api/cards`, `GET/PATCH/DELETE /api/cards/[id]`, `POST /api/cards/bulk`, `GET/PATCH /api/cards/[id]/image`, `POST /api/images/backfill`, `POST/GET/DELETE /api/cards/[id]/photo` | `withAuth` + `userId`-scoped; Zod-validated; `bulk` runs in `db.transaction`; `image`/`images/backfill` resolve Tier 1 (catalog/Scryfall/Pokémon/TCGdex) & optional Tier 2 SearXNG `https://` URLs (`src/lib/images/resolver.ts`, `backfill.ts`); `photo` stores opt-in local uploads under `data/uploads/` (5 MB cap) |
| **Sales & Sync** | `POST /api/cards/[id]/sell`, `POST /api/cards/[id]/sync`, `GET /api/sales`, `DELETE /api/sales/[id]`, `GET /api/transactions` | `withAuth` + `userId`-scoped; `sell` atomically inserts `sales` row and archives/decrements owned card; `transactions` serves paginated/filtered sales + purchases |
| **Collections** | `GET/POST /api/collections`, `PATCH/DELETE /api/collections/[id]` | `withAuth` + `userId`-scoped binders, vaults, and boxes |
| **Portfolio** | `GET /api/portfolio/history`, `GET /api/portfolio/ticker` | `withAuth` + `userId`-scoped historical snapshots & ticker movers |
| **Import & Backup** | `POST /api/import/csv`, `GET /api/export/csv`, `GET/POST /api/import/csv/presets`, `GET/POST /api/backup` | `withAuth` + `userId`-scoped; `export/csv` streams owned (or `?includeSold=true`) RFC-4180 CSV with custom column headers; `import/csv` & `backup` restore (`replace`/`merge`) run inside `db.transaction` |
| **Catalogs & Sets** | `GET /api/catalog/scryfall`, `GET /api/catalog/pokemon`, `GET /api/catalog/cert`, `GET/POST/DELETE /api/catalog/sets`, `GET /api/catalog/sets/cards` | `withAuth`; Scryfall, Pokémon TCG, PSA/BGS/CGC cert lookup, and local set catalog |
| **Pricing & Jobs** | `POST /api/pricing/identify`, `POST /api/pricing/sync`, `GET /api/jobs` | `withAuth` + `userId`-scoped; zero-key pricing (`Scryfall`, `TCGdex`, `TCGCSV`, `130point`, `PSA APR`, `COMC`), SearXNG web disambiguation (`identify`), & async background job queue |
| **Notifications** | `GET/PATCH /api/notifications` | `withAuth` + `userId`-scoped persistent alerts (`unread`, `read`, `saved`, `deleted` lifecycle) |
| **Scanner** | `POST /api/scan/preprocess`, `GET /api/scan/matches`, `GET/POST /api/scan/analyze`, `POST /api/scan/preview` | `withAuth`; `sharp` zone crop + Tesseract/ZXing prep, Top-5 catalog/Scryfall/Pokémon match picker, batch duplicate-merge/artwork preview, and configurable Vision AI (`src/lib/visionProviders.ts`) |
| **Settings** | `GET/PATCH /api/settings`, `POST /api/settings/test` | `withAuth` + `userId`-scoped `app_settings` & upstream provider test |
| **Vault MCP** | `POST/GET/DELETE /api/mcp`, `GET/POST/DELETE /api/mcp/tokens` | Bearer-authenticated (`mcp_tokens`, SHA-256 hashed, `read`/`write` scopes) Streamable HTTP MCP server (`src/mcp/tools.ts`); token CRUD via `withAuth` |

---

## 3. Data Model (`src/db/schema.ts` & `src/db/index.ts`)

| Table | Purpose & Key Columns |
|---|---|
| `user`, `session`, `account`, `verification` | Better Auth identity tables (`emailVerified`, `token`, OAuth `providerId`, `expiresAt`) |
| `collections` | Per-user binders, boxes, and vaults (`userId` `NOT NULL`, `name`, `type`, `description`) |
| `cards` | Inventory rows (`userId` `NOT NULL`, `collectionId`, `category`, `status`, `condition`, `quantity`, integer `costBasisCents`, `costBasisSource` (`manual`/`estimated`/`pulled`/`unknown`), sold `marketValueCents`, active `listedPriceCents`, `priceLocked`, JSON `attributes`, plus promoted indexed columns: `image_url`, `grade_company`, `grade_value`, `cert_number`, `buy_thesis`, and compound `(user_id, status, updated_at)` / `(user_id, category)` indexes) |
| `cards_fts` | SQLite FTS5 virtual table kept in sync via `INSERT`/`UPDATE`/`DELETE` triggers (`src/db/index.ts`) for fast full-text card search |
| `price_snapshots` | Append-only per-card market value history (`cardId`, `marketValueCents`, `source`, `recordedAt`) |
| `sales` | Realized P&L ledger (`userId` `NOT NULL`, `cardId`, `quantity`, `salePriceCents`, `feesCents`, `shippingCents`, `buyThesis`, `platform`) |
| `portfolio_daily_snapshots` | Daily aggregated portfolio value snapshots per user |
| `app_settings` | Per-user key-value store for optional Vision AI keys, SearXNG URL, pricing/image confidence thresholds, and sync/alert preferences |
| `catalog_sets` | Local set directory (`installed`, `isCustom`, `sourceUrl`, `lastSyncedAt`) |
| `catalog_cards` | Local card index per set (`name`, `cardNumber`, `imageUrl`, `marketValueCents`) |
| `jobs` | Background job tracking (`userId` `NOT NULL`, `type`: `price_sync` / `images_backfill`, `status`, `progress`, `total`, `resultJson`, `error`) |
| `notifications` | Persistent per-user alerts (`userId` `NOT NULL`, optional `cardId`, `type`, `severity`, `dedupeKey`, `readAt`, `savedAt`, `dismissedAt`) with unique `(userId, dedupeKey)` index |
| `mcp_tokens` | Scoped Bearer API tokens (`userId` `NOT NULL`, `name`, `tokenPrefix`, unique `tokenHash` SHA-256, `scope` `read`/`write`, `lastUsedAt`, `revokedAt`) |

---

## 4. Backend Rules & Invariants

1. **Integer Cents Only & Sold vs. Listed Separation:** All money values (`costBasisCents`, `marketValueCents`, `listedPriceCents`, `salePriceCents`, `feesCents`, `shippingCents`) are stored and computed in integer cents (`src/lib/portfolio.ts`). Completed/sold comps drive `marketValueCents` (with minimum-sample gating against 1-comp spikes), while active asks populate `listedPriceCents` separately. Never store floats in SQLite.
2. **Multi-User Isolation:** Every protected API route uses `withAuth` (`src/lib/authContext.ts`), and every query/mutation/export/sync scopes reads and writes by `userId`. `collections.userId`, `cards.userId`, `sales.userId`, and `jobs.userId` are `NOT NULL`.
3. **Owned vs. Non-Owned Statuses:** `NON_OWNED_STATUSES = ["sold"]` and `isOwnedCardStatus()` (`src/lib/cardConstants.ts`) exclude archived `sold` cards from owned portfolio totals, cost basis, binder stats, and reports while keeping them queryable in `/transactions` and `/collection?status=sold`.
4. **Zod + Promoted Columns + Transactions:** Every API route validates input with Zod (`src/lib/validation.ts`), syncs promoted columns via `extractPromotedCardColumns()`, and wraps multi-row writes (`bulk`, `sell`, `import/csv`, `backup` restore) in `db.transaction(...)`.
5. **Auth Origins & Secret Persistence:** `src/lib/betterAuth.ts` accepts same-host `Host`/`X-Forwarded-Host` origins (for dynamic Docker/Unraid ports) plus `BETTER_AUTH_TRUSTED_ORIGINS`, and auto-persists `.auth-secret` in the DB directory when `BETTER_AUTH_SECRET` is omitted.
6. **SSRF & Upstream Guards:** All `src/lib/` external HTTP clients route through `fetchWithTimeout` (`src/lib/http.ts`, `DEFAULT_UPSTREAM_TIMEOUT_MS = 8_000`), and `src/lib/pricing/` validates external feeds with bounded timeouts and safe fallback handling.

---

## 5. Setup & Environment Notes

### Local Development Commands
```bash
pnpm install
pnpm db:seed   # optional sample vault
pnpm dev       # starts Next.js dev server (http://localhost:3000)
pnpm check     # eslint + tsc --noEmit + vitest run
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
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Unset | Optional Vision AI fallback for `/api/scan/analyze` |
| `PSA_API_TOKEN` | Unset | Optional PSA cert lookup token fallback |
| `WAXLY_SEARXNG_URL` | Unset | Optional self-hosted SearXNG base URL (e.g. `http://localhost:8080` or `http://searxng:8080` with `compose.yaml --profile search`) |
