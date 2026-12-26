# Waxly (`web-waxly`)

A local-first trading card collection & portfolio tracker for Magic: The Gathering, Pokémon, Sports cards (Baseball, Basketball, Football), and graded slabs.

## Key Capabilities
- **Dashboard (`/`):** Market value vs. cost basis (integer cents), interactive `45D` / `90D` / `1Y` / `All` history chart, Hobby Cash Flow & Price Tiers, Vault Concentration Treemap, 7D/30D Top Movers, Sell Signals, and Vault Hygiene audit.
- **Collection (`/collection`):** FTS5 full-text search, server-side pagination, triage quick-filters, Batch Edit & bulk actions, and Card Detail Drawer with Card Image Resolver (`Find Image`), local photo uploads, Grading EV calculator, & ATH/momentum badges.
- **Binders & Boxes (`/binders`):** Organize binders, storage boxes, and graded vaults with Table/Grid views, search/type filters, inline editing, and per-location ROI.
- **Transactions (`/transactions`):** Server-paginated Purchases, Sales Ledger, and net-of-fees Realized P&L.
- **Reports (`/reports`):** Annual Cash Flow & Tax Summary, Insurance / Replacement Value report (Print/PDF & CSV), Strategy & Category ROI Scorecard, Duplicates & Consolidation, and Vault Health Audit.
- **Alerts (`/notifications`):** Per-user notification center (Weekly Reports, Price Pops/Drops, New ATH, Stale Sync, Missing Valuation) with `Unread` / `Read` / `Saved` / `Deleted` lifecycle tabs and `?cardId=` deep-links.
- **Import & Backup (`/data`):** RFC-4180 CSV Import/Export (via `GET /api/export/csv` with optional `?includeSold=true` toggle) and full-vault JSON Backup/Restore.
- **Hybrid Card Scanner:** Webcam + multi-photo batch queue (`BatchScanStagingTray`) with `sharp` zone preprocessing + Tesseract.js OCR, ZXing slab barcode cert lookup, Top-5 match picker, and optional Vision AI (8-provider dropdown) with Pre-Grade Condition Hints.
- **Configuration (`/settings`):** Active games, configurable **Pricing Min Confidence** (`low`/`medium`/`high`, default `medium`) & **Image Auto-Fill Confidence** (`50–100%`, default `80%`), zero-key Scryfall / TCGdex / TCGCSV / YGOPRODeck / 130point / COMC / PSA APR pricing, optional self-hosted SearXNG (`Smart Identify` & Tier 2 image search), alert channels, MCP tokens, and Google account linking.

See the **[Waxly Wiki](https://github.com/lukeaugur/web-waxly/wiki)** ([docs/wiki/](docs/wiki/)) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full setup, scanner, and architecture guides.

## Stack
- **Framework:** Next.js 16 (App Router, `output: "standalone"`) + TypeScript 6 + Tailwind CSS v4
- **Database:** SQLite (`better-sqlite3` with WAL mode) + Drizzle ORM
- **Validation & Testing:** Zod, Vitest + React Testing Library, Playwright

## Local Development

```bash
pnpm install
pnpm db:seed   # optional sample vault
pnpm dev
```

Verify lint, types, and feature tests:

```bash
pnpm check     # eslint + tsc --noEmit + vitest run
pnpm build     # production standalone build
```

## Docker Deployment

Waxly ships with a multi-stage `Dockerfile` and `compose.yaml` that persists SQLite (`waxly.db`) and uploaded card photos (`data/uploads/`) in `./data`:

```bash
docker compose up -d --build
```

By default, `compose.yaml` binds `127.0.0.1:${WAXLY_PORT:-3000}:3000` so external traffic cannot bypass your reverse proxy.

### Authentication & Multi-User Isolation (Better Auth)
Waxly uses **Better Auth** (`email/password` + optional **Google OAuth**) so every user's vault, binders, sales, settings, and jobs are isolated to their account:

```yaml
environment:
  - WAXLY_DB_PATH=/app/data/waxly.db
  # Optional when hosting behind HTTPS / reverse proxy (auto-persisted secret in /app/data/.auth-secret if omitted)
  # - BETTER_AUTH_URL=https://waxly.example.com
  # - BETTER_AUTH_SECRET=your-32-byte-random-secret
  # - GOOGLE_CLIENT_ID=your-google-client-id
  # - GOOGLE_CLIENT_SECRET=your-google-client-secret
```

## Reverse Proxy Setup

- **Use a subdomain** (e.g., `waxly.example.com`) rather than a subpath (`/waxly`).
- **Allow at least 25 MB request bodies** so 5 MB card photo uploads, AI vision scans, CSV imports, and JSON vault restores are not rejected by proxy defaults.
- **Terminate TLS (`https://`)** at the proxy — browsers require HTTPS (or `localhost`) for the webcam card scanner (`getUserMedia`).

### Caddy Example (`Caddyfile`)

```caddyfile
waxly.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

### Nginx Example

```nginx
server {
    listen 443 ssl http2;
    server_name waxly.example.com;

    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## License
[MIT](LICENSE)

