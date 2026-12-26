# Waxly (`web-waxly`)

Waxly is a local-first, self-hosted trading card collection and portfolio tracker for **Magic: The Gathering**, **Pokémon**, **Sports Cards** (Baseball, Basketball, Football), and **Graded Slabs** (PSA, BGS, CGC, SGC).

## Core Features
- **Dashboard (`/`):** Real-time market value vs. cost basis (in integer cents), interactive `45D` / `90D` / `1Y` / `All` history chart, Hobby Cash Flow & Price Tiers, Vault Concentration Treemap, Top Movers, Sell Signals, and Vault Hygiene audit.
- **Collection (`/collection`):** SQLite FTS5 full-text search, server-side pagination, triage quick-filters, batch edit & bulk actions (move binder, update condition/status, sync prices, delete), and Card Detail Drawer with local photo uploads, Grading EV calculator, & ATH/momentum badges.
- **Binders & Boxes (`/binders`):** Organize binders, storage boxes, and graded vaults with Table/Grid views, search/type filters, inline editing, and per-location ROI.
- **Transactions (`/transactions`):** Server-paginated card purchases, sales, and net-of-fees realized P&L across `All Activity`, `Sales`, and `Purchases`.
- **Reports (`/reports`):** Annual Cash Flow & Tax Summary, Insurance / Replacement Value report (Print/PDF & CSV), Strategy & Category ROI Scorecard, Duplicates & Consolidation, and Vault Health Audit.
- **Alerts (`/notifications`):** Per-user notification center with `Unread` / `Read` / `Saved` / `Deleted` lifecycle tabs, weekly reports, price alerts, and `?cardId=` deep-links.
- **Import & Backup (`/data`):** CSV Import/Export (`GET /api/export/csv` with optional sold-card export) and full-vault JSON Backup/Restore.
- **Hybrid Card Scanner:** Webcam and multi-photo batch queue (`BatchScanStagingTray`) supporting `sharp` zone preprocessing + Tesseract.js OCR, ZXing slab barcode cert lookup, Top-5 match picker, and optional Vision AI with **Pre-Grade Condition Hints**.
- **Pricing, Artwork & Settings (`/settings`):** Built-in zero-key Scryfall, TCGdex, TCGCSV, YGOPRODeck, 130point, COMC, and PSA APR pricing, configurable pricing & image confidence thresholds (default `80%` for images), optional self-hosted SearXNG for Smart Identify & Tier 2 image search, MCP tokens, and Google account linking.

## Quick Links
- [[Installation & Docker|Installation-and-Docker]]
- [[Configuration & API Keys|Configuration-and-API-Keys]]
- [[Card Scanner|Card-Scanner-and-CLIP]]
- [[CSV Import & Backup|CSV-Import-and-Backup]]
- [[Vault MCP Server|MCP-Server]]
- [[Architecture & Development|Architecture-and-Development]]
- [UI/UX & Process Flows](../UI_UX_FLOWS.md)
