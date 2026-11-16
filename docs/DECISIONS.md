# Architecture Decision Records (ADRs)

## ADR-001: Tracking Format (`docs/`)
- **Status:** Accepted
- **Decision:** Use a single compact `docs/STATE.json` for machine-readable state plus concise Markdown files (`BACKLOG.md`, `DECISIONS.md`, `IDEAS.md`).
- **Rationale:** Minimizes token/credit usage when loading context at the start of a session while keeping prose human-readable in GitHub.

## ADR-002: Test Strategy
- **Status:** Accepted
- **Decision:** Vitest (unit/integration) + React Testing Library + Playwright (E2E) + TypeScript strict mode.
- **Rationale:** Fast feedback loop on macOS 27.2; Drizzle + SQLite lets integration tests run against an isolated `:memory:` or temp SQLite DB, while Playwright tests real browser flows (CSV import, dashboard math, filtering).

## ADR-003: Application Stack & Data Layer
- **Status:** Accepted
- **Decision:**
  - **Framework:** Next.js (App Router) + TypeScript
  - **UI:** Tailwind CSS + shadcn/ui
  - **Database:** Local-first SQLite on disk via Drizzle ORM (`drizzle-kit` for migrations)
  - **Package Manager:** `pnpm`
- **Rationale:** Easy to manage as a single repo, zero external infra needed for V1, and Drizzle's schema translates cleanly to Postgres/Turso if cloud sync is added later.

## ADR-004: V1 Scope & Domain Model
- **Status:** Accepted
- **Categories:** Magic: The Gathering, Baseball, Basketball, Football (modeled with a shared core `cards` table + flexible `attributes` JSON column for game/sport-specific fields like mana cost, set/team, rookies, parallels, or grade).
- **Primary Views:** Collection management + Portfolio & Value Dashboard (cost basis vs. current market value, gain/loss).
- **Ingestion:** Manual entry + CSV import in V1; Scryfall / Sports / PriceCharting APIs deferred to Phase 2.

## ADR-005: Containerization (Docker)
- **Status:** Accepted
- **Decision:** Package Waxly with Next.js `output: "standalone"`, a multi-stage `Dockerfile`, `.dockerignore`, and `compose.yaml` mounting `./data:/app/data` for SQLite persistence.
- **Rationale:** Makes Waxly lift-and-shift portable across macOS (Docker Desktop/OrbStack), Linux servers, NAS devices, or any container host with `docker compose up -d`.
