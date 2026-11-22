# Waxly (`web-waxly`)

A local-first trading card collection & portfolio tracker for Magic: The Gathering, Pokémon, Sports cards, and graded slabs.

## Stack
- **Framework:** Next.js 16 (App Router, `output: "standalone"`) + TypeScript + Tailwind CSS v4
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

By default, `compose.yaml` binds `127.0.0.1:3000:3000` so external traffic cannot bypass your reverse proxy.

### Optional Vault Lock (`WAXLY_ACCESS_TOKEN`)
When hosting Waxly behind a reverse proxy or on a shared network, set `WAXLY_ACCESS_TOKEN` in `compose.yaml` (or your `.env`):

```yaml
environment:
  - WAXLY_DB_PATH=/app/data/waxly.db
  - WAXLY_ACCESS_TOKEN=your-long-random-secret
```

When set, `src/proxy.ts` gates both SSR pages (rewriting unauthenticated visitors to `/unlock`) and `/api/*` routes (leaving `/api/health` public for container healthchecks). Submitting the token sets an `HttpOnly`, `SameSite=Lax` cookie (`Secure` automatically when `X-Forwarded-Proto: https` is present).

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
