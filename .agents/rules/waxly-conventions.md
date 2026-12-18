# Waxly Engineering Conventions & Guardrails

Concrete patterns derived from real bugs, architecture decisions, and regressions in `web-waxly`:

## Architecture & Retired Systems
- **Zero-Key Pricing & Search (Phase 87):** All 6 keyed pricing/catalog/cert/search APIs (`thecardapi`, `tradingcardapi`, `justtcg`, `compsniper`, `gemrate`, `serper`) and the `services/waxly-pricer` sidecar + `packages/contracts` workspace were retired. Use built-in zero-key sources (`Scryfall`, `TCGdex`, `TCGCSV`, `MTGJSON`, `130point`, `COMC`, `PSA APR`, `YGOPRODeck`, `Lorcast`), optional self-hosted **SearXNG**, and optional Vision AI keys (`gemini_api_key`, `openai_api_key`).
- **Active Databases:** `data/waxly.db` is the default DB (`pnpm dev`); `data/playground.db` is the seeded test DB (`pnpm dev:playground` / `pnpm db:playground`). Always check which DB is active before inspecting SQLite rows.
- **Playground Deduplication:** Never append synthetic suffixes (like `-${variantIndex}`) to `cardNumber` in `scripts/seed-playground.ts`; matching `(binder, category, name, setName, cardNumber, condition)` rows must merge into `quantity`.

## UI Primitives, CSS & Hydration
- Always use shared primitives from `src/components/ui/`: `<Select>`, `<Input>`, `<Button>`, `<Tabs>`, `<Card>`, `<Dialog>`. Do not inline raw `<select className="rounded-lg border...">` styles.
- Active tabs, filters, and segmented pills must use the global translucent amber style: `bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300` (never solid bright yellow fills).
- Standard control heights: `h-9` for forms, `h-8` (`size="sm"`) for compact toolbars.
- **Unified Table & List Standard:** Wrap every tabular/list view (`/collection`, `/transactions`, `/notifications`, `/binders`) in `<Card className="overflow-hidden gap-0 py-0">` with a `border-b border-border bg-muted/30 px-5 py-3` toolbar and the shared `<Table>` primitive (`src/components/ui/table.tsx`). Do **not** override `TableHead`/`TableCell` padding per page (`px-4`/`py-3` mismatches) and never double-pad stacked `<Card><CardContent className="p-4">`. Rely on `ui/table.tsx` tokens (`TableHeader` `bg-muted/20`, `TableHead` `h-9 px-3 first:ps-4 last:pe-4 text-xs uppercase tracking-wider text-muted-foreground`, `TableCell` `px-3 py-2.5 first:ps-4 last:pe-4`).
- **Native `<select>` CSS:** Keep `:where(select)` in `src/app/globals.css` as `align-content: center; line-height: 1.5; white-space: nowrap;`. Do not set `padding-top: 0; padding-bottom: 0;` (it top-aligns text on macOS/Chromium).
- **Hydration Safety:** Add `suppressHydrationWarning` on SSR-rendered relative timestamps or `toLocaleString()` output (e.g., `getPriceSyncDisplay` in `CollectionTable.tsx`, `CardPriceSyncBadge.tsx`) to prevent React hydration mismatches.
- **External Artwork `<img>`:** Always include `referrerPolicy="no-referrer"`, `outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10`, and `thumbnailUrl` fallback on `onError` (`CardImagePickerPanel.tsx`).
- **React 19 Lint Rules:** Avoid calling `setState` synchronously inside `useEffect` (`react-hooks/set-state-in-effect`); use `useRef` for previous-state flags and update state only inside async callbacks/promises.

## Shared Helpers (Do Not Duplicate)
- **Percent Change & Math:** `calculatePercentChange(deltaCents, baselineCents, decimals)` in `src/lib/portfolio.ts`
- **Snapshot Baselines:** `findBaselineSnapshot(snapshots, cutoffMs)` in `src/lib/snapshots.ts`
- **Median Pricing:** `computeMedian(sorted)` in `src/lib/pricing/normalize.ts`
- **Comp Query Builder:** `buildCardCompQuery(input)` in `src/lib/comps.ts`

## Backend, Auth, Images & Jobs
- **Better Auth Signatures:** Check `node_modules/better-auth/dist` types or Context7 before coding (e.g., `authClient.unlinkAccount({ accountId: account.id })` expects the `account` row primary key `id`, not `providerId`).
- **Foreign Keys on `jobs`:** Never pass `""` as `userId` to `createJob()`—`jobs.user_id` references `user.id`. In background schedulers (`src/instrumentation.ts`), iterate over actual rows from `user`.
- **Image Resolution & Review Flags:**
  - In `src/lib/images/resolver.ts`, `tier2Configured` must always reflect `Boolean(getConfiguredSearxngUrl(db, userId))`, independent of `includeTier2`.
  - Automated backfill (`src/lib/images/backfill.ts`) uses `minConfidenceScore = 90` and records `imageReviewNeeded: true` + `imageBestConfidence` when skipped. Clear both keys in `cards.attributes` in both `/api/cards/[id]/image` and `/api/cards/[id]/photo`.
- **Empty-Vault History:** Never return stale `portfolio_daily_snapshots` rows when `todayPoint.cardCount === 0`; clear stale rows and return `[]`.
- **Test-Stable Contracts:** Preserve existing accessible labels and callback arities asserted by Vitest (e.g., `"Self-Hosted SearXNG URL (Optional)"` in `PricingPreferencesSection.tsx`, single-arg `onBatchEdit(patch)` when `resyncPrices` is false in `BulkActionsBar.tsx`).

## Sandbox, Docker & Package Manager
- **Sandbox Network / Lock Boundaries:** `pnpm install`, `git commit`, `git push`, and Docker/OrbStack commands require `BypassSandbox: true` in this environment.
- **No Unsynced Workspace Edits:** Never modify `pnpm-workspace.yaml` or `package.json` dependencies inside the offline sandbox without immediately running `pnpm install` with `BypassSandbox: true`; otherwise `pnpm check` hangs trying to recreate `node_modules` without DNS.
- **Local SearXNG (macOS OrbStack):** `docker` may live at `/Applications/OrbStack.app/Contents/MacOS/xbin/docker` rather than `PATH`; use `scripts/ensure-searxng.mjs` (`pnpm dev` / `pnpm dev:playground`).
