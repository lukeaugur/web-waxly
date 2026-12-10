# Waxly (`web-waxly`)

Waxly is a local-first, self-hosted trading card collection and portfolio tracker for **Magic: The Gathering**, **Pokémon**, **Sports Cards** (Baseball, Basketball, Football), and **Graded Slabs** (PSA, BGS, CGC, SGC).

## Core Features
- **Portfolio Overview (`/`):** Real-time market value vs. cost basis (in integer cents), interactive `45D` / `90D` / `1Y` / `All` history chart, **Net Liquidation Value** toggle, Top Movers, Take-Profit Sell Signals, Vault Hygiene audit, and Weekly Vault Digest.
- **Collection & Sales Ledger (`/collection`):** SQLite FTS5 full-text search, server-side pagination, bulk actions (move binder, update condition/status, sync prices, delete), Card Detail Drawer with local photo uploads & ATH/momentum badges, **Want List (`wanted`)** tracking, and realized P&L sales ledger.
- **Binders & Master Sets (`/binders`):** Per-binder valuation and **Master Set Completion** checklists with 1-click **Vault**, **Want**, and **eBay Comps** actions on missing cards.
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
