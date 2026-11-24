# Companion Pricing Sidecar Architecture (`waxly-pricer`)

Waxly supports a **Custom Pricing Sidecar URL** (`custom_pricing_api_url` in Configuration or `CUSTOM_PRICING_API_URL` env var) so market pricing and sold-comp lookups can be served by an independent companion service. Keeping the pricer in its own container (and optionally its own git repository) isolates upstream scraper/API churn from the core Waxly vault.

---

## 1. HTTP Contract Expected by Waxly

Waxly sends `GET` requests to your configured endpoint (`src/lib/thecardapi.ts` → `lookupTheCardApiPricing`):

### Request
```http
GET {CUSTOM_PRICING_API_URL}?q=2024+Topps+Chrome+Shohei+Ohtani+%231&limit=15&platform=ebay
Accept: application/json
x-market-api-key: <optional if configured in Waxly>
```

| Query Param | Required | Description |
| :--- | :--- | :--- |
| `q` | Yes | Search string (e.g., `"2024 Topps Chrome Shohei Ohtani #1"`) |
| `limit` | No | Max sales/comp records requested (`1–50`, default `15`) |
| `platform` | No | `"ebay"` or `"tcgplayer"` (omitted when `"all"`) |

### Response (`200 OK`, `application/json`)
Waxly accepts `{ sales: [...] }` (or `{ data: [...] }` / `{ results: [...] }`) and computes IQR-trimmed median, average, low/high, liquidity score, and platform arbitrage automatically from the returned records:

```json
{
  "sales": [
    {
      "id": "comp-1",
      "title": "2024 Topps Chrome Shohei Ohtani #1",
      "price_cents": 2450,
      "currency": "USD",
      "sold_at": "2026-11-20T18:30:00Z",
      "platform": "ebay",
      "grade": "Raw",
      "listing_url": "https://www.ebay.com/itm/..."
    }
  ]
}
```

- **Price fields supported:** `price_cents` (integer cents, preferred) or `price` / `sold_price` (dollars, float or string).
- **Timestamp fields supported:** `sold_at` / `soldAt` / `date` (ISO-8601).

---

## 2. Running Side-by-Side in Docker Compose

You can run `waxly-pricer` alongside `waxly` on the same Compose network without coupling their codebases or git repos:

```yaml
services:
  waxly:
    build: .
    environment:
      - CUSTOM_PRICING_API_URL=http://waxly-pricer:4000/v1/market/sales
    depends_on:
      - waxly-pricer

  waxly-pricer:
    image: ghcr.io/your-org/waxly-pricer:latest # or build: ../waxly-pricer
    ports:
      - "4000:4000"
    volumes:
      - pricer-cache:/app/data
```

Because `waxly` communicates strictly over HTTP JSON, `waxly-pricer` can live in a sibling directory, a separate git repository, or a different machine/host entirely.

---

## 3. Recommended Sidecar Adapters & Caching

1. **SQLite / Disk Cache (`TTL 12–24h`):** Cache normalized comp responses by `(query, platform)` so repeated daily syncs stay fast and polite to upstream sources.
2. **MTG & Pokémon:** Use Scryfall bulk/API data and **TCGCSV (`tcgcsv.com`)** daily JSON/CSV mirrors (no HTML scraping needed).
3. **Sports Cards (`baseball`, `basketball`, `football`):**
   - **eBay Developer API (Official Free Tier):** Query completed/active listings safely without triggering anti-bot/CAPTCHA blocks.
   - **CSV / PriceCharting / SportsCardsPro Import:** Load periodic CSV price exports into the sidecar's SQLite index for offline lookups.
