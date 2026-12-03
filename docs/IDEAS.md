# Feature Ideas & Parking Lot

> Unscheduled ideas to evaluate and flesh out before promoting to `docs/BACKLOG.md`.

## Future Ideas (Queued for Later)
- **Pricing Functionality (Complete Revamp):** Revisit and revamp pricing end-to-end — reliable data sources, pricing freshness/accuracy, comps UX, and removing fragile/slow adapters.
- **Card Set Organization (Universal Set Catalog):** Support any type of card/TCG/sport, rethink how sets are listed and grouped, how much metadata should be autofilled, and which external services/APIs to rely on.

## Next-Level Tech & Backend Ideas
- **Deterministic CV Centering Gauge (`sharp` / Canvas):** Detect card border frames and measure exact pixel centering ratios (`L/R`, `T/B`, e.g., `53/47`) against PSA/BGS grading thresholds (`55/45` PSA 10, `60/40` PSA 9), paired with perspective dewarping for angled phone photos.
- **`sqlite-vec` + SigLIP 2 / DINOv2 Visual Matching:** Replace in-memory JS cosine similarity loops with `sqlite-vec` (native C SIMD vector search inside SQLite) and upgrade from `clip-vit-base-patch32` to SigLIP 2 or DINOv2 via `@huggingface/transformers` for finer parallel/border/set-symbol matching.
- **Offline-First Card-Show Sync (PWA + IndexedDB / SQLite-WASM):** Package Waxly as an installable PWA with local offline storage for scanning, comp checks, and trade logging at card shows, syncing deltas back to Unraid `waxly.db` once reconnected.
- **Vault MCP Server (`@modelcontextprotocol/sdk`):** Expose `waxly.db` via a local Model Context Protocol server so AI assistants can query live inventory, build trade bundles from `for_trade` cards, or audit liquidity.

## Next-Level UX & Collector Features
- **Virtual 9-Pocket Binder View (with Ghost Missing Cards):** Visual 3×3 binder pages on `/binders` showing card artwork in each pocket, with dimmed "ghost" slots for missing Master Set cards featuring 1-click **Want** or **eBay Comps** actions.
- **Card-Show Trade Evaluator ("My Side vs. Their Side"):** Split-screen trade builder selecting from `for_trade` inventory vs. scanned/searched incoming cards, showing live market + net-liquidation delta and executing atomic swaps in SQLite.
- **Grading EV ("Should I Grade This?") Calculator:** Compare `Raw` vs. `PSA 9` vs. `PSA 10` comps against grading fees, shipping, and CV centering scores to compute Expected Value (`EV`) and break-even gem rate before submitting.
- **Vault Treemap Heatmap & Self-Hosted Price Alert Webhooks:** Value-sized, 7D/30D-colored treemap for concentration risk, plus Discord / `ntfy.sh` / Pushover webhooks during daily price sync when `wanted` cards drop below target price or `vaulted` cards hit take-profit spikes.

## Earlier Ideas (Implemented in Phases 6–40)
- [x] Additional Pricing APIs (Pokémon TCG, JustTCG, TradingCardAPI, `waxly-pricer` eBay/TCGCSV/SportsCardsPro)
- [x] Cert Lookup (PSA / BGS / CGC slab barcodes)
- [x] Set Completion & Master Set Missing Card Actions
- [x] Card Status Tags (`Vaulted`, `For Trade`, `In Deck`, `Listed`, `Sold`, `Want List`)
- [x] Backup & Media (JSON vault backup/restore & local card photo uploads)
- [x] Historical Analytics (`price_snapshots`, `portfolio_daily_snapshots`, Top Movers, Binder ROI)
