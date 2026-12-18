# Waxly Engineering Conventions & Guardrails

Concrete patterns derived from real bugs and regressions in `web-waxly`:

## UI Primitives & Styling
- Always use shared primitives from `src/components/ui/`: `<Select>`, `<Input>`, `<Button>`, `<Tabs>`, `<Card>`, `<Dialog>`. Do not inline raw `<select className="rounded-lg border...">` styles.
- Active tabs, filters, and segmented pills must use the global translucent amber style: `bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300` (never solid bright yellow fills).
- Standard control heights: `h-9` for forms, `h-8` (`size="sm"`) for compact toolbars.

## Backend, Database & External Libs
- **Better Auth Signatures:** Before calling Better Auth client/server APIs, check `node_modules/better-auth/dist` types or Context7 (e.g., `authClient.unlinkAccount({ accountId: account.id })` expects the `account` row primary key `id`, not `providerId`).
- **Foreign Keys on `jobs`:** Never pass `""` as `userId` to `createJob()`—`jobs.user_id` enforces a FK to `user.id`. In background schedulers (`src/instrumentation.ts`), iterate over actual rows from `user`.
- **`cards.attributes` Cleanup:** When mutating or clearing card image/review flags (`imageUrl`, `imageReviewNeeded`, `imageBestConfidence`), delete obsolete keys from `attrs` in both `/api/cards/[id]/image` and `/api/cards/[id]/photo`.
- **Empty-Vault History:** Never return stale `portfolio_daily_snapshots` rows when `todayPoint.cardCount === 0`; clear stale rows and return `[]`.

## Sandbox & Package Manager
- Do not edit `pnpm-workspace.yaml` or `package.json` dependencies inside the offline sandbox without immediately running `pnpm install` outside the sandbox (`BypassSandbox: true`); otherwise `pnpm check` will hang attempting to recreate `node_modules` without DNS.
- Keep `data/playground.db` deduplicated—never append synthetic suffixes (like `-${variantIndex}`) to `cardNumber` in `scripts/seed-playground.ts`.
