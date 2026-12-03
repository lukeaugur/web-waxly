# Installation & Docker Deployment

## 1. Unraid & Community Applications

Waxly includes an Unraid Community Applications XML template at `unraid/waxly.xml` and publishes multi-arch images (`linux/amd64`, `linux/arm64`) to `ghcr.io/lukeaugur/web-waxly:latest`.

- **Custom Ports:** Map any Unraid host port to container port `3000` (e.g. `3847 -> 3000`), or set `PORT` in Host network mode. Better Auth automatically trusts same-host `Host` / `Origin` headers on your LAN IP and custom port.
- **Permissions (`PUID` / `PGID`):** Set `PUID=99` and `PGID=100` (`nobody:users` on Unraid). The container entrypoint adjusts ownership of `/app/data` before dropping root privileges via `gosu`.
- **Auth Secret & Persistence:** If `BETTER_AUTH_SECRET` is left blank, Waxly generates and persists a 32-byte random secret at `/app/data/.auth-secret` so user sessions survive container updates.
- **Reverse Proxy / Google OAuth:** Set `BETTER_AUTH_URL` (e.g., `https://waxly.example.com`) when exposing via Swag / Nginx Proxy Manager / Cloudflare Tunnel or enabling `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`.

---

## 2. Docker Compose

Waxly ships with two containers in `compose.yaml`:
- **`waxly`** (`port 3000` by default, customizable via `WAXLY_PORT`): Next.js 16 standalone app (`node:26-bookworm-slim` for native `better-sqlite3`, `sharp`, and `onnxruntime-node` support).
- **`waxly-pricer`** (`port 4000`): Companion pricing & scraper sidecar (`node:26-alpine`).

```bash
git clone https://github.com/lukeaugur/web-waxly.git
cd web-waxly
docker compose up -d --build
```

### Persistent Volumes & Environment Variables
- `./data:/app/data` stores:
  - `waxly.db` (SQLite database with WAL mode)
  - `.auth-secret` (auto-generated Better Auth signing key if `BETTER_AUTH_SECRET` is unset)
  - `uploads/` (local card photos)
  - `hf-cache/` (`HF_HOME=/app/data/hf-cache` so the local CLIP ONNX model persists across container recreates)
- `./data/pricer:/app/data` stores `pricer.db` and auto-imported CSV price files (`imports/`).
- By default, `compose.yaml` binds `127.0.0.1:${WAXLY_PORT:-3000}:3000` and `127.0.0.1:4000:4000` so external traffic cannot bypass your reverse proxy.

### Authentication & OAuth
Waxly uses **Better Auth** (`email/password` + optional **Google OAuth**). Set `BETTER_AUTH_URL` to your public HTTPS URL and optionally configure `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` and `BETTER_AUTH_TRUSTED_ORIGINS` (comma-separated).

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
