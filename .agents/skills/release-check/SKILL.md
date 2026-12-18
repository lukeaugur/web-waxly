---
name: release-check
description: Run final verification, suppression audit, doc sync, and commit workflow before wrapping up any phase or feature in web-waxly.
---

# Release Check Workflow (`web-waxly`)

1. **Static Check & Tests:** Run `pnpm check` (`eslint` + `tsc --noEmit` + `vitest run`) and confirm 0 errors/warnings.
   - If auth, onboarding, bulk actions, or settings flows changed, also run `pnpm test:e2e`.
   - If investigating runtime issues, inspect `data/waxly.log` and `.next/dev/logs/next-development.log`.
2. **Suppression & Stale Reference Audit:**
   - Verify no lazy suppressions (`@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `as any`) were introduced in `src/` (only justified `@next/next/no-img-element` comments for arbitrary external/local card artwork).
   - Ensure no stale references to retired keyed APIs (`thecardapi`, `tradingcardapi`, `justtcg`, `compsniper`, `gemrate`, `serper`) or `services/waxly-pricer` remain in edited code or docs.
3. **State & Docs Sync:**
   - Mark completed items `[x]` in `docs/BACKLOG.md` and record follow-ups as `[ ]`.
   - Update `phase` in `docs/STATE.json`.
   - Update `docs/ARCHITECTURE.md`, `docs/UI_UX_FLOWS.md`, and relevant `docs/wiki/*` pages if routes, schema, env vars, or settings changed.
4. **Commit & Push:** Use `BypassSandbox: true` in this environment. Use `git add -A` when deletions exist, commit with a conventional message (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`), and push to `origin/main`.
