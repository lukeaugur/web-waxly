# Architecture & Development

## Tech Stack
- **Frontend & API:** Next.js 16 (App Router, Turbopack, `output: "standalone"`), React 19, TypeScript 6, Tailwind CSS v4 (Obsidian & Amber theme)
- **Database:** SQLite (`better-sqlite3` with WAL mode + foreign keys) + Drizzle ORM + FTS5 (`cards_fts`)
- **Validation:** Zod (`src/lib/validation.ts`)
- **Testing:** Vitest + React Testing Library + Playwright E2E

## Key Engineering Invariants
1. **Integer Cents Only:** All money values (`costBasisCents`, `marketValueCents`, `salePriceCents`, `feesCents`, `shippingCents`) are stored and computed in integer cents.
2. **Owned vs. Non-Owned Statuses:** `NON_OWNED_STATUSES = ["sold", "wanted"]` and `isOwnedCardStatus()` ensure `sold` and `wanted` cards are excluded from owned totals and set completion.
3. **Transactional Multi-Row Writes:** Bulk updates, sales, CSV imports, and backup restores run inside `db.transaction(...)`.
4. **FTS5 + Binary CLIP Storage:** `cards_fts` stays synced via SQLite triggers; `catalog_card_embeddings` stores raw `Float32Array` `BLOB`s.

## Commands
```bash
pnpm check        # eslint + tsc --noEmit + root vitest + waxly-pricer check
pnpm build        # Next.js production standalone build
pnpm db:generate  # Generate Drizzle SQLite migration after editing src/db/schema.ts
pnpm db:seed      # Seed sample vault data
pnpm db:playground # Seed 500 cards + 15 sales into data/playground.db
pnpm test:scan    # Run live Tesseract OCR fixtures against synthetic cards
pnpm test:e2e     # Run Playwright E2E suite (port 3100)
pnpm mcp          # Run local stdio Vault MCP Server
```

For deeper internals, see [docs/ARCHITECTURE.md](https://github.com/lukeaugur/web-waxly/blob/main/docs/ARCHITECTURE.md) and [docs/DECISIONS.md](https://github.com/lukeaugur/web-waxly/blob/main/docs/DECISIONS.md).


## UI & Authentication Architecture
- **UI System:** Built with `shadcn/ui` primitives (`src/components/ui/`) and Tailwind CSS v4 with dual **Dark** (`oklch()` + `light-dark()` Obsidian & Amber default) and **Light** themes toggled via `ThemeProvider` / `ThemeToggle`. Primary views are `/` (`OverviewView`), `/collection` (`CollectionView`), `/binders` (`BindersView`), `/transactions` (`TransactionsView`), `/notifications` (`NotificationsView`), `/data` (`DataSyncView`), `/settings` (`SettingsView`), and `/login` (`LoginView`).
- **Auth & User Context:** Server Components and API routes (`withAuth` in `src/lib/authContext.ts`) verify the Better Auth session and scope all queries/mutations (`collections`, `cards`, `sales`, `jobs`, `app_settings`, `backup`, `priceSync`) by `userId`. Unauthenticated visitors to `/` see the Waxly login page (`LoginView`).
- **Full Route, Schema & Environment Reference:** See [docs/ARCHITECTURE.md](https://github.com/lukeaugur/web-waxly/blob/main/docs/ARCHITECTURE.md) for the complete API route map, SQLite schema (including `cards` promoted indexed columns and `jobs`), backend rules, and environment variable notes.
