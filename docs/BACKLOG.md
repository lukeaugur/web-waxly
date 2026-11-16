# Waxly Build Backlog

> Keep entries concise (`[ ]` todo, `[/]` in progress, `[x]` done).

## Phase 0: Foundation & Planning
- [x] Initialize repo with `.gitignore`, `README.md`, and `docs/` tracking structure
- [x] Complete architecture & V1 scope quiz
- [x] Record finalized stack & data model in `docs/DECISIONS.md`

## Phase 1: App Scaffold & Test Harness
- [x] Initialize Next.js (App Router, TypeScript, Tailwind CSS v4) with `pnpm`
- [x] Configure Drizzle ORM + local SQLite (`data/waxly.db`) + `drizzle-kit`
- [x] Configure Vitest + React Testing Library (unit & DB integration tests)
- [x] Configure Playwright (E2E browser tests)
- [x] Add `Dockerfile`, `compose.yaml`, and `.dockerignore` for portable containerization

## Phase 2: Core Data Model & Ingestion
- [x] Define schema: `collections`, `cards`, `price_snapshots`
- [x] Support MTG, Baseball, Basketball, Football via shared fields + Zod-validated `attributes`
- [x] Seed sample data across all 4 categories (`pnpm db:seed`)
- [x] Build portfolio valuation helpers & RFC-4180 CSV parser with unit tests

## Phase 3: V1 UI & Portfolio Dashboard
- [/] Portfolio & Value Dashboard + Collection table (`src/app/page.tsx`)
- [ ] CRUD API routes (`/api/cards`, `/api/collections`, `/api/import/csv`)
- [ ] Add/Edit Card modal & Bulk CSV Import UI
- [ ] Search, category/condition filters, and Playwright E2E tests
