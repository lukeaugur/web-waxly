---
name: release-check
description: Run final verification, suppression audit, doc sync, and commit workflow before wrapping up any phase or feature in web-waxly.
---

# Release Check Workflow (`web-waxly`)

1. **Static Check & Tests:** Run `pnpm check` (`eslint` + `tsc --noEmit` + `vitest run`) and confirm 0 errors/warnings.
2. **Suppression Audit:** Verify no lazy suppressions (`@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `as any`) were introduced in `src/`.
3. **State & Docs Sync:**
   - Mark completed items `[x]` in `docs/BACKLOG.md` and record follow-ups as `[ ]`.
   - Update `phase` in `docs/STATE.json`.
   - Update `docs/ARCHITECTURE.md` / `docs/wiki/*` if routes, schema, env vars, or settings changed.
4. **Commit & Push:** Stage explicitly (or `git add -A` when deletions exist), commit with a conventional commit message (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`), and push to `origin/main`.
