# AGENTS.md — Waxly (`web-waxly`)

Read this file and `docs/STATE.json` first (plus `docs/HANDOFF.md` if it exists). Keep initial context reads minimal—only read files directly relevant to the current feature.

---

## Session Workflow (One Feature Per Chat)

1. **Boot & Triage:**
   - Read `docs/STATE.json` (and `docs/HANDOFF.md` if resuming an in-progress feature).
   - Once per day (when `last_security_check` in `docs/STATE.json` is missing or older than today) or when starting a new milestone, check GitHub Dependabot alerts/PRs (`gh api repos/lukeaugur/web-waxly/dependabot/alerts?state=open` & `gh pr list`) and `pnpm audit`; update `last_security_check` (`YYYY-MM-DD`) in `docs/STATE.json` and ask whether to patch any open alerts before starting feature work.
2. **Plan Before Non-Trivial Edits:**
   - For non-trivial features, schema/migration changes, or architectural/route changes, output a concise step-by-step plan and wait for confirmation before writing code. Small, unambiguous multi-file fixes and their tests can proceed directly.
3. **Verify & Sync Before Finishing:**
   - Run `pnpm check` and confirm zero errors without suppressions.
   - Update `docs/BACKLOG.md`, `docs/STATE.json`, and any affected docs (`docs/ARCHITECTURE.md`, `docs/wiki/*`, `README.md`), then commit changes **and push to `origin/main`** so GitHub stays in sync with local.
   - After pushing (or when triaging a session), check GitHub Actions build status and fix any failing workflows (`gh run list --limit 10` / `gh run view <id> --log-failed`).
4. **Session Handoff Protocol:**
   - Whenever asked to *"prepare a handoff"* or *"wrap up this session"* (or if context is getting full before a feature is complete), write/update `docs/HANDOFF.md` with: **Goal**, **Completed vs. Remaining Checklist**, **Modified Files**, **Key Decisions/Constraints**, and **Next Immediate Action** so a fresh chat can resume without prior history. Delete `docs/HANDOFF.md` once the feature is complete and committed.

---

## Stack & Commands

- **Stack:** Next.js 16 (App Router), TypeScript 6, Tailwind CSS v4, SQLite (`better-sqlite3` + Drizzle ORM), Zod, Vitest, Playwright, Docker (`output: "standalone"`).
- **Verify everything in one command:** `pnpm check` (`lint` + `typecheck` + `vitest run`)
- **Build / Seed / E2E:** `pnpm build` | `pnpm db:seed` | `pnpm test:e2e`
- **Migrations:** Edit `src/db/schema.ts`, then run `pnpm db:generate`. Never drop `bootstrapLegacyDbIfNeeded` in `src/db/index.ts`.

---

## Repo Map

- `docs/STATE.json` — Current phase, stack, active tasks, `last_security_check` (read first)
- `docs/HANDOFF.md` — Ephemeral mid-feature state for cross-chat resumption (present only while a feature spans sessions)
- `docs/ARCHITECTURE.md` — Full map of UI/API routes, SQLite data models, backend rules, and environment notes
- `docs/BACKLOG.md` | `docs/DECISIONS.md` | `docs/IDEAS.md` — Plan, ADRs, parking lot
- `.agents/rules/waxly-conventions.md` — Repo-specific guardrails (UI primitives, Better Auth checks, `jobs.userId` FK, sandbox/pnpm)
- `.agents/skills/new-api-route/` | `.agents/skills/release-check/` — Reusable checklists for API routes and pre-commit verification
- `src/db/schema.ts` — Drizzle SQLite tables (`user`, `session`, `account`, `verification`, `collections`, `cards`, `price_snapshots`, `sales`, `portfolio_daily_snapshots`, `app_settings`, `catalog_sets`, `catalog_cards`, `jobs`) & indexes
- `src/db/index.ts` — `createDb()` / `getDb()` + legacy DB migration bootstrap + `cards_fts` FTS5 triggers
- `src/lib/validation.ts` — Zod schemas (`createCardSchema`, `createCollectionSchema`, `updateSettingsSchema`) & `extractPromotedCardColumns`
- `src/lib/authContext.ts` — `withAuth` route wrapper (`getRequestUserId` + `401` + `userId` scoping) & `src/lib/betterAuth.ts`
- `src/lib/portfolio.ts` — Integer-cent math (`parseDollarsToCents`, `formatCents`, `calculatePortfolioSummary`)
- `src/lib/csv.ts` — RFC-4180 `parseCardsCsv` & `cardsToCsv`
- `src/lib/scryfall.ts` — Scryfall API client & `mapScryfallCardToMatch`
- `src/app/api/` — `auth/`, `backup/`, `cards/`, `catalog/`, `collections/`, `export/`, `health/`, `images/`, `import/csv/`, `jobs/`, `mcp/`, `notifications/`, `portfolio/`, `pricing/`, `sales/`, `scan/`, `sets/`, `settings/`, `transactions/`
- `src/components/` — `AppShell.tsx`, `OverviewView.tsx`, `CollectionView.tsx`, `BindersView.tsx`, `TransactionsView.tsx`, `DataSyncView.tsx`, `NotificationsView.tsx`, `SettingsView.tsx`, `LoginView.tsx`, `AddEditCardModal.tsx`, `CsvImportModal.tsx`, `CollectionModal.tsx`, `WebcamScannerModal.tsx`

---

## Non-Negotiable Invariants

### Data, Security & Resilience
- **Integer Money:** Store all currency as integer cents (`costBasisCents`, `marketValueCents`). Never store floats in SQLite.
- **Validation & Transactions:** Validate all API inputs with Zod (`src/lib/validation.ts`) and wrap multi-row writes in `db.transaction(...)`.
- **Failure & Security Boundaries:** Enforce `withAuth` and strict `userId` scoping on data access. Implement bounded timeouts (`AbortSignal.timeout`), retries/backoff for transient upstream failures where safe, idempotency for imports/syncs/jobs, and SSRF/redirect guards for external dependencies.

### UI & Styling
- **Theme & Tokens:** Use `oklch()` + `light-dark()` semantic tokens (Obsidian & Amber dark default + Light Mode, `amber-400`/`amber-500` primary, `emerald`/`rose` gain/loss — no `slate-*` or `blue` accents). Use CSS token variables (`var(--primary)`, `var(--border)`, `var(--card)`, `var(--muted-foreground)`) in SVG charts.
- **Layout & Polish:** Enforce `overscroll-contain` on all scrollable overlays/dialogs/dropdowns; use `outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10` on card `<img>` artwork; keep nested padded radii concentric (`outer = inner + padding`).

### Code Quality & Testing
- **Static Analysis & No Lazy Suppressions:** Run `pnpm check` and fix root causes from concrete failures. Never silence lint or type errors with `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, or `as any`.
- **Feature-Scoped Tests:** Every new `lib` helper, API route, or component must include a feature-scoped Vitest test (`*.test.ts(x)` — never phase-wide test files) and pass `pnpm check`.
- **Clean Naming & Shallow Nesting:** Use descriptive names (including units where helpful, e.g., `delaySeconds`, `cacheTtlMs`) and avoid deep nesting via early returns and small helper functions.
- **Library Docs & Health Checks:** Use Context7 MCP (when available) to validate up-to-date library APIs. Periodically step outside the immediate feature to spot duplication, outdated patterns, or dead code across the codebase.

### State, Docs & Git Sync
- **State, Backlog & GitHub Sync:** Track all work (features, fixes, refactors, and identified follow-up/to-do items) in `docs/BACKLOG.md` and `docs/STATE.json`. Commit and push changes to `origin/main` at the end of every phase or task (syncing/merging with `origin/main` via pull/rebase first if needed) so GitHub stays updated with local.
- **Docs & Wiki Sync:** Keep `docs/ARCHITECTURE.md`, `README.md`, `docs/wiki/Installation-and-Docker.md`, `docs/wiki/Architecture-and-Development.md`, and relevant `docs/wiki/` pages (synced via `.github/workflows/sync-wiki.yml`) updated whenever features, routes, schema, backend rules, or env vars change.

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
