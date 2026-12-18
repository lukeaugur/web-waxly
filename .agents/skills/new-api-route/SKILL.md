---
name: new-api-route
description: Scaffold a new Next.js App Router API route in web-waxly with auth, Zod validation, transactions, and feature-scoped Vitest coverage.
---

# New API Route Checklist (`web-waxly`)

1. **Auth & Error Wrapper:** Wrap every handler with `withAuth(async (request, userId, context) => { ... }, "api/<domain>")` from `@/lib/authContext`.
2. **Next.js 16 Dynamic Params:** Type route params as `context: { params: Promise<{ id: string }> }` and `const { id } = await context.params;` before use.
3. **Input Validation:** Define/reuse a Zod schema in `src/lib/validation.ts` (or route-local schema if single-use). Validate via `safeParse` or `parseValidatedBody` and return `400` with `z.flattenError(parsed.error)` on failure.
4. **Tenant Scoping & Attributes:** Filter every Drizzle query/update/delete by `eq(table.userId, userId)`. Never trust client-supplied `userId`. When updating `cards.attributes`, delete obsolete keys (e.g., `imageReviewNeeded`) rather than leaving stale flags.
5. **Transactions & Integer Money:** Wrap multi-row writes in `db.transaction((tx) => { ... })`. Store all currency as integer cents (`*Cents`).
6. **Reuse Shared Helpers:** Use `calculatePercentChange` (`src/lib/portfolio.ts`), `findBaselineSnapshot` (`src/lib/snapshots.ts`), `computeMedian` (`src/lib/pricing/normalize.ts`), and `buildCardCompQuery` (`src/lib/comps.ts`).
7. **External Calls & Long Jobs:**
   - Outbound HTTP: use `fetchWithTimeout` (`src/lib/http.ts`) plus SSRF guards (`isSafeExternalImageUrl` or origin allowlists).
   - Long-running batch work: enqueue via `POST /api/jobs` (`202` + `queueMicrotask`), report cumulative `onProgress(checked, total)`, and use internal chunking (`batchSize: 0` for full-vault loops) with a valid `user.id` FK.
8. **Feature-Scoped Test:** Add `src/app/api/<route>/__tests__/route.test.ts` mocking `@/db` and `@/lib/authContext` with `createDb(":memory:")` (closing `sqlite` in `afterEach`). Cover happy path (`200`/`201`), `400` validation failure, and `userId` isolation.
9. **Verify & Sync:** Run `pnpm check`, update `docs/ARCHITECTURE.md` route table, and update `docs/BACKLOG.md` / `docs/STATE.json`.
