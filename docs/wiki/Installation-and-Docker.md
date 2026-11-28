# Installation & Docker Deployment

## 1. Docker Compose (Recommended for Unraid / Self-Hosting)

Waxly ships with two containers in `compose.yaml`:
- **`waxly`** (`port 3000`): Next.js 16 standalone app (`node:25-bookworm-slim` for native `better-sqlite3`, `sharp`, and `onnxruntime-node` support).
- **`waxly-pricer`** (`port 4000`): Companion pricing & scraper sidecar (`node:26-alpine`).

```bash
git clone https://github.com/lukeaugur/web-waxly.git
cd web-waxly
docker compose up -d --build
```

### Persistent Volumes & Environment Variables
- `./data:/app/data` stores:
  - `waxly.db` (SQLite database with WAL mode)
  - `uploads/` (local card photos)
  - `hf-cache/` (`HF_HOME=/app/data/hf-cache` so the local CLIP ONNX model persists across container recreates)
- `./data/pricer:/app/data` stores `pricer.db` and auto-imported CSV price files (`imports/`).
- By default, `compose.yaml` binds `127.0.0.1:3000:3000` and `127.0.0.1:4000:4000` so external traffic cannot bypass your reverse proxy.

### Optional Vault Lock (`WAXLY_ACCESS_TOKEN`)
When exposing Waxly behind a reverse proxy, set `WAXLY_ACCESS_TOKEN` in `compose.yaml`:

```yaml
environment:
  - WAXLY_DB_PATH=/app/data/waxly.db
  - CUSTOM_PRICING_API_URL=http://waxly-pricer:4000/v1/market/sales
  - WAXLY_ACCESS_TOKEN=your-long-random-secret
```

This gates all SSR pages (rewriting to `/unlock`) and `/api/*` routes (leaving `/api/health` public for container healthchecks) using an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when `X-Forwarded-Proto: https` is present).

---

## 2. Reverse Proxy Setup (HTTPS + 25 MB Body Limit)

- **Use a subdomain** (e.g., `waxly.example.com`) rather than a subpath.
- **Allow at least 25 MB request bodies** for card photo uploads, vision scans, CSV imports, and JSON vault restores.
- **Terminate TLS (`https://`)** — browsers require HTTPS (or `localhost`) for webcam access (`getUserMedia`).

### Caddy (`Caddyfile`)
```caddyfile
waxly.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

### Nginx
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

---

## 3. Local Development (Without Docker)

Requirements: **Node.js 24+** and **pnpm 10+**.

```bash
pnpm install
pnpm --dir services/waxly-pricer install
pnpm db:seed   # optional sample vault
pnpm dev       # starts Next.js Turbopack on http://localhost:3000
```

In a second terminal (optional, for the pricing sidecar):
```bash
pnpm --dir services/waxly-pricer dev
```
