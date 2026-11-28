# Companion Pricing Sidecar (`services/waxly-pricer`)

`waxly-pricer` is a standalone Node/TypeScript HTTP service (`port 4000`) that resolves sold comps, market pricing, and sports set checklists over HTTP JSON.

## Layered Resolution Pipeline (`GET /v1/market/sales`)
1. **SQLite TTL Cache** (`comp_cache`, default 12h)
2. **Local CSV Price Index** (`csv_price_index` — auto-ingests `.csv` files placed in `/app/data/imports/` on startup or uploaded via `POST /v1/imports/csv`)
3. **Official eBay Browse API** (+ optional Marketplace Insights sold comps)
4. **SportsCardsPro Web Scraper** (polite per-host rate limiting)
5. **TCGCSV** (free daily TCGplayer Pokémon & MTG market pricing)
6. **Scryfall** (fallback for MTG queries)

Every live lookup appends to `price_observations` (`GET /v1/market/history`).

## eBay Developer Credentials
Set these under `waxly-pricer` in `compose.yaml` (or `services/waxly-pricer/.env.local` for local dev — never committed):

```yaml
environment:
  - PRICER_PORT=4000
  - PRICER_DB_PATH=/app/data/pricer.db
  - EBAY_CLIENT_ID=your-ebay-app-client-id
  - EBAY_CLIENT_SECRET=your-ebay-cert-client-secret
  # Optional:
  # - EBAY_SANDBOX=true          # auto-detected for -SBX- App IDs
  # - EBAY_INSIGHTS_ENABLED=true # if approved for eBay Marketplace Insights
```

Test your eBay OAuth + Browse API connection anytime:
```bash
curl http://127.0.0.1:4000/v1/ebay/test
```

## HTTP Endpoints
- `GET /health` — Service & SQLite cache/index counts
- `GET /v1/market/sales?q=...&platform=...&limit=15` — Sales/comp lookup
- `GET /v1/market/history?q=...` — Append-only observation history
- `GET /v1/catalog/sets?q=...` — Search SportsCardsPro sets
- `GET /v1/catalog/checklist?url=...` — Scrape & cache set checklists (7-day TTL)
- `POST /v1/imports/csv` — Ingest price CSV into `csv_price_index`
- `GET /v1/ebay/test` — Verify eBay OAuth + Browse API connectivity
- `DELETE /v1/cache` — Clear `comp_cache`
