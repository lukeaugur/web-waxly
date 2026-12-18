---
name: new-api-route
description: Scaffold a new Next.js App Router API route in web-waxly with auth, Zod validation, transactions, and feature-scoped Vitest coverage.
---

# New API Route Checklist (`web-waxly`)

1. **Auth & Error Wrapper:** Wrap every handler with `withAuth(async (request, userId, context) => { ... }, "api/<domain>")` from `@/lib/authContext`.
2. **Input Validation:** Define/reuse a Zod schema in `src/lib/validation.ts` (or route-local schema if single-use). Validate request bodies via `safeParse` and return `400` with `z.flattenError(parsed.error)` on failure.
3. **Tenant Scoping:** Filter every Drizzle query/update/delete by `eq(table.userId, userId)`. Never trust client-supplied `userId`.
4. **Transactions & Integer Money:** Wrap multi-row writes in `db.transaction((tx) => { ... })`. Store all currency as integer cents (`*Cents`).
5. **External Calls:** Use `fetchWithTimeout` (`src/lib/http.ts`) and SSRF checks (`isSafeExternalImageUrl` or origin allowlists) for any outbound fetch.
6. **Feature-Scoped Test:** Add `src/app/api/<route>/__tests__/route.test.ts` testing `200`/`201`, `400` validation failure, and `userId` isolation.
7. **Verify & Sync:** Run `pnpm check`, update `docs/ARCHITECTURE.md` route table, and update `docs/BACKLOG.md` / `docs/STATE.json`.
