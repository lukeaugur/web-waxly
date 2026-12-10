# Waxly (`web-waxly`)

Waxly is a local-first, self-hosted trading card collection and portfolio tracker for **Magic: The Gathering**, **Pokémon**, **Sports Cards** (Baseball, Basketball, Football), and **Graded Slabs** (PSA, BGS, CGC, SGC).

## Core Features
- **Dashboard (`/`):** Real-time market value vs. cost basis (in integer cents), interactive `45D` / `90D` / `1Y` / `All` history chart, **Net Liquidation Value** toggle, Vault Concentration Treemap, Top Movers, Take-Profit Sell Signals, and Vault Hygiene audit.
- **Collection (`/collection`):** SQLite FTS5 full-text search, server-side pagination, batch edit & bulk actions (move binder, update condition/status, sync prices, delete), Card Detail Drawer with local photo uploads, Grading EV calculator, & ATH/momentum badges, and **Want List (`wanted`)** tracking.
- **Binders & Boxes (`/binders`):** Organize binders, storage boxes, and graded vaults with Table/Grid views, search/type filters, inline editing, and per-location ROI.
- **Transactions (`/transactions`):** Track card purchases, sales, and realized P&L across `All Activity`, `Sales`, and `Purchases`.
- **Hybrid Card Scanner:** Webcam and multi-photo batch queue (`BatchScanStagingTray`) supporting `sharp` zone preprocessing + Tesseract.js OCR, ZXing slab barcode cert lookup, local CPU **CLIP Visual Matching** (`@huggingface/transformers`), and optional Vision AI (Gemini / OpenAI) with **Pre-Grade Condition Hints**.
- **Pricing & Catalogs (`/settings`):** Built-in Scryfall & Pokémon TCG lookups, JustTCG, TradingCardAPI, TheCardAPI, full-vault JSON Backup/Restore, and the companion `waxly-pricer` sidecar (eBay Browse API, TCGCSV, Scryfall, SportsCardsPro).

## Quick Links
- [[Installation & Docker|Installation-and-Docker]]
- [[Configuration & API Keys|Configuration-and-API-Keys]]
- [[Card Scanner & CLIP|Card-Scanner-and-CLIP]]
- [[Pricing Sidecar (waxly-pricer)|Pricing-Sidecar-waxly-pricer]]
- [[CSV Import & Backup|CSV-Import-and-Backup]]
- [[Vault MCP Server|MCP-Server]]
- [[Architecture & Development|Architecture-and-Development]]
- [UI/UX & Process Flows](../UI_UX_FLOWS.md)
