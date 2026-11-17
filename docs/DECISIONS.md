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

## ADR-006: Hybrid Webcam Scanner & Error-First Logging
- **Status:** Accepted
- **Decision:** Run barcode detection (`@zxing/browser`) and OCR (`tesseract.js`) client-side first, with `/api/scan/analyze` optionally upgrading to Gemini or OpenAI Vision when `GEMINI_API_KEY` / `OPENAI_API_KEY` is configured. Suppress non-error browser/ZXing console noise and write server errors to `data/waxly.log`.
- **Rationale:** Keeps scanning zero-cost and local-first by default while allowing high-accuracy AI recognition when an API key is provided.

## ADR-007: Multi-Page App Router Architecture
- **Status:** Accepted
- **Decision:** Split the single-page dashboard into three focused routes sharing [`AppShell`](../src/components/AppShell.tsx): `/` (Overview), `/collection` (full table, filters, sort, CSV), and `/binders` (binder/vault organizer).
- **Rationale:** Keeps the landing page clean and scannable while giving power-user inventory tools dedicated space.

## ADR-008: Legacy SQLite Migration Bootstrap
- **Status:** Accepted
- **Decision:** Keep `bootstrapLegacyDbIfNeeded` in `src/db/index.ts` to seed `__drizzle_migrations` when opening pre-migration SQLite databases (including 0-row `__drizzle_migrations` tables).
- **Rationale:** Prevents `table cards already exists` startup failures for existing local `data/waxly.db` files.

