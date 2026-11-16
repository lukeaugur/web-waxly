# Waxly Build Backlog

> Keep entries concise (`[ ]` todo, `[/]` in progress, `[x]` done).

## Phase 0: Foundation & Planning
- [x] Initialize repo with `.gitignore`, `README.md`, and `docs/` tracking structure
- [x] Complete architecture & V1 scope quiz
- [x] Record finalized stack & data model in `docs/DECISIONS.md`

## Phase 1: App Scaffold & Test Harness
- [ ] Initialize Next.js (App Router, TypeScript, Tailwind CSS) with `pnpm`
- [ ] Configure Drizzle ORM + local SQLite (`waxly.db`) + `drizzle-kit`
- [ ] Configure Vitest + React Testing Library (unit & DB integration tests)
- [ ] Configure Playwright (E2E browser tests)
- [ ] Add `lint`, `typecheck`, `test`, and `test:e2e` scripts

## Phase 2: Core Data Model & Ingestion
- [ ] Define schema: `cards`, `collections` (binders/boxes), `price_snapshots`, `tags`
- [ ] Support MTG, Baseball, Basketball, Football via shared fields + typed `attributes` JSON
- [ ] Seed sample data across all 4 categories for dev & tests
- [ ] Build CRUD + Zod validation + CSV import parser

## Phase 3: V1 UI & Portfolio Dashboard
- [ ] App shell & navigation
- [ ] Portfolio & Value Dashboard (total market value, total cost basis, unrealized gain/loss, category breakdown)
- [ ] Collection table with search, category/set/player/team filters, and inline/modal editing
- [ ] Add Card & Bulk CSV Import flows
