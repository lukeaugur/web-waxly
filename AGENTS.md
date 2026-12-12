# AGENTS.md — Waxly (`web-waxly`)

> Read this file and `docs/STATE.json` first. Keep context reads minimal.

## Stack & Commands
- **Stack:** Next.js 16 (App Router), TypeScript 6, Tailwind CSS v4, SQLite (`better-sqlite3` + Drizzle ORM), Zod, Vitest, Playwright, Docker (`output: "standalone"`).
- **Verify everything in one command:** `pnpm check` (`lint` + `typecheck` + `vitest run`)
- **Build / Seed / E2E:** `pnpm build` | `pnpm db:seed` | `pnpm test:e2e`
- **Migrations:** Edit `src/db/schema.ts`, then run `pnpm db:generate`. Never drop `bootstrapLegacyDbIfNeeded` in `src/db/index.ts`.

## Repo Map
- `docs/STATE.json` — Current phase, stack, active tasks (read first)
- `docs/ARCHITECTURE.md` — Full map of UI/API routes, SQLite data models, backend rules, and environment notes
- `docs/BACKLOG.md` | `docs/DECISIONS.md` | `docs/IDEAS.md` — Plan, ADRs, parking lot
- `src/db/schema.ts` — Drizzle SQLite tables (`user`, `session`, `account`, `verification`, `collections`, `cards`, `price_snapshots`, `sales`, `portfolio_daily_snapshots`, `app_settings`, `catalog_sets`, `catalog_cards`, `catalog_card_embeddings`, `jobs`) & indexes
- `src/db/index.ts` — `createDb()` / `getDb()` + legacy DB migration bootstrap + `cards_fts` FTS5 triggers
- `src/lib/validation.ts` — Zod schemas (`createCardSchema`, `createCollectionSchema`, `updateSettingsSchema`) & `extractPromotedCardColumns`
- `src/lib/authContext.ts` — `withAuth` route wrapper (`getRequestUserId` + `401` + `userId` scoping) & `src/lib/betterAuth.ts`
- `src/lib/portfolio.ts` — Integer-cent math (`parseDollarsToCents`, `formatCents`, `calculatePortfolioSummary`)
- `src/lib/csv.ts` — RFC-4180 `parseCardsCsv` & `cardsToCsv`
- `src/lib/scryfall.ts` — Scryfall API client & `mapScryfallCardToMatch`
- `src/app/api/` — `auth/`, `backup/`, `cards/`, `catalog/`, `collections/`, `health/`, `import/csv/`, `jobs/`, `portfolio/`, `pricing/`, `sales/`, `scan/`, `sets/`, `settings/`
- `src/components/` — `AppShell.tsx`, `OverviewView.tsx`, `CollectionView.tsx`, `BindersView.tsx`, `DataSyncView.tsx`, `SettingsView.tsx`, `LoginView.tsx`, `AddEditCardModal.tsx`, `CsvImportModal.tsx`, `CollectionModal.tsx`, `WebcamScannerModal.tsx`

## Non-Negotiable Invariants
1. **Money is integer cents** (`costBasisCents`, `marketValueCents`). Never store floats in SQLite.
2. **Validate all API inputs with Zod** (`src/lib/validation.ts`) and wrap multi-row writes in `db.transaction(...)`.
3. **Theme & Global UI Polish:** `oklch()` + `light-dark()` semantic tokens (Obsidian & Amber dark default + Light Mode, `amber-400`/`amber-500` primary, emerald/rose gain/loss — **no `slate-*` or blue accents**); use CSS token variables (`var(--primary)`, `var(--border)`, `var(--card)`, `var(--muted-foreground)`) in SVG charts; enforce `overscroll-contain` on all scrollable overlays/dialogs/dropdowns; use `outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10` on card `<img>` artwork; and keep nested padded radii concentric (`outer = inner + padding`).
4. **Tests:** Every new lib helper, API route, or component must include a **feature-scoped** Vitest test (`*.test.ts(x)` — never phase-wide test files) and pass `pnpm check`.
5. **Docs & Best Practices:** Always use the Context7 MCP (when available) to validate up-to-date library APIs and modern coding best practices.
6. **Tracking & Git Commits:** EVERYTHING we do (new features, fixes, refactors, and identified follow-up/to-do items) MUST be tracked in `docs/BACKLOG.md` and `docs/STATE.json` so app scope, completed work, and remaining tasks stay accurate across sessions. Commit changes at the end of every phase or task.
7. **Dependabot & Dependency Hygiene:** At the start of every new session or feature, check GitHub Dependabot alerts/PRs (`gh api repos/lukeaugur/web-waxly/dependabot/alerts?state=open` & `gh pr list`) and `pnpm audit`, and ask the user whether to align and patch any outdated or vulnerable dependencies right away.
8. **Wiki Documentation Sync:** ALWAYS update the relevant pages in `docs/wiki/` (the single source of truth synced to the GitHub Wiki via `.github/workflows/sync-wiki.yml`) whenever a feature is added, removed, or changed.
9. **Clean Naming & Shallow Nesting:** Use clear, descriptive names (including units where helpful, like `delaySeconds` or `cacheTtlMs`) and avoid deep nesting by using early returns and small helper functions so code stays easy to follow.
10. **Periodic Project-Wide Health Checks:** Periodically step outside the immediate feature to spot duplication, outdated patterns, or dead code across the wider codebase and clean them up.
11. **Architecture & Setup Documentation Sync:** Keep `docs/ARCHITECTURE.md` (routes, data models, and backend rules) as well as setup instructions and environment notes (`README.md`, `docs/wiki/Installation-and-Docker.md`, `docs/wiki/Architecture-and-Development.md`) up to date whenever routes, schema, backend rules, or env vars change.
12. **Enforce Static Analysis & Ban Lazy Suppressions:** Always run automated lint and type/test checks (`pnpm check`) and fix root causes from concrete failures rather than piling on patches. Never silence lint or type errors with `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, or `as any` just to pass a check.
13. **Plan for Failures Beyond the Happy Path:** Always implement proper error handling, bounded timeouts (`AbortSignal.timeout`), retries/backoff for transient upstream failures where safe, idempotency for imports/syncs/jobs, and strict security boundaries for auth (`withAuth`), data access (`userId` scoping + Zod + `db.transaction`), and external dependencies (SSRF/redirect guards).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
