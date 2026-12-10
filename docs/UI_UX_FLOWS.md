# Waxly UI/UX & Process Flows

> Complete map of every route, header, interactive element, modal/drawer, and end-to-end user workflow in `web-waxly`. Verified against the live application (`http://localhost:3000`).

---

## 1. Global Shell (`src/components/AppShell.tsx`)

All authenticated routes render inside `AppShell`:
- **Left Sidebar (`w-60`):**
  - Brand link (`Waxly` → `/`) + global primary CTAs: **`+ Add Card`** (opens `AddEditCardModal`) and **`Scan`** (opens `WebcamScannerModal`).
  - Navigation links: **Dashboard** (`/`), **Collection** (`/collection`), **Binders & Boxes** (`/binders`), **Transactions** (`/transactions`), **Data & Sync** (`/data`), **Notifications** (`/notifications`, with unread count badge), **Configuration** (`/settings`).
  - Footer: Active user info + theme toggle + **Sign Out**.
- **Top Notification Banner (`TopNotificationBanner.tsx`):**
  - Sticky slim banner above `<header>` on all pages *except* `/notifications`, showing unread alert count, latest alert title, **`View alerts`** (`/notifications`), **`Mark all read`**, and persistent dismiss (`localStorage`).
- **Page Header (`<header>`):**
  - Displays `<h1>` title, descriptive subtitle, and optional page-level `actions` (currently only **`Mark All Read`** on `/notifications`).

---

## 2. Route & Interactive Element Map

### Dashboard (`/`, `src/components/OverviewView.tsx`)
- **Subtitle:** `Portfolio valuation, category allocation, and market movers`
- **KPI Grid (`PortfolioKpiGrid.tsx`):** Market Value, Cost Basis, Unrealized Gain / Loss (with wrapped `ROI%` and `Realized` P&L sub-line net of fees & shipping), Total Cards (units, unique rows, binder count).
- **Portfolio Value History (`PortfolioHistoryChart.tsx`):** Timeframe pills (`7D`, `30D`, `90D`, `All`) + Net Liquidation Value toggle.
- **Categories Card:** Scrollable breakdown linking directly to `/collection?category=<slug>`.
- **Vault Concentration Heatmap (`VaultTreemapCard.tsx`):** Binary-partition treemap with `Cards` (click opens `CardDetailDrawer`), `Games`, and `Binders` groupings.
- **Portfolio Insights (`PortfolioInsightsTabs.tsx`):**
  - `Highest Value Cards` & `Recently Updated` (clickable rows with `ChevronRight` cue → opens `CardDetailDrawer`).
  - `Top Movers (30D)` (30D gainers & losers from `price_snapshots`).
  - `Binder & Vault ROI` (per-location valuation summary).
  - `Alerts` (conditionally shown when `sellSignals` or `vaultHygiene` issues exist).

### Collection (`/collection`, `src/components/CollectionView.tsx`)
- **Subtitle:** `Search, filter, and manage your <N> owned cards`
- **Toolbar (`CollectionToolbar.tsx`):**
  - Category filter pills (`All` + enabled/owned categories).
  - Search input (SQLite FTS5 full-text search across name, set, attributes, notes; `150ms` debounce).
  - Dropdown filters: Binder (`All Binders`, `Unassigned`, or binder ID), Condition (`NM`, `LP`, `MP`, `HP`, `DMG`, `GRADED`), Status (`Vaulted`, `For Trade`, `Listed`, `Wanted`, `Sold`), Sort (`Recently Updated`, `Market Value`, `Gain / Loss`, `Name`).
- **Bulk Actions Bar (`BulkActionsBar.tsx`):** Appears when ≥1 row is checked: `Batch Edit` (opens multi-field `Dialog`), `Sync Prices`, `Delete` (opens `<Dialog>` confirmation), `Clear`.
- **Table (`CollectionTable.tsx`):**
  - Row checkbox, Card name (click → `CardDetailDrawer`) + status badge + notification bell link (`/notifications?cardId=...`), Category (`xl+`), Set (`2xl+`), Condition badge, inline `−` / `+` quantity stepper, Cost (`xl+`, inline under Market below `xl`), Market + sync confidence badge, and Actions (eBay Sold Comps link, Edit pencil → `AddEditCardModal`, Delete trash → `Delete card?` `<Dialog>`).
- **Pagination (`CollectionPaginationBar.tsx`):** `25 / 50 / 100 / All` rows per page + `Prev` / `Next` controls.

### Binders & Boxes (`/binders`, `src/components/BindersView.tsx`)
- **Subtitle:** `Organize binders, storage boxes, and graded vaults`
- **KPI Strip:** Total Locations, Stored Cards, Stored Market Value (with unrealized P&L), Loose / Unassigned shortcut (`/collection?binder=unassigned`).
- **Toolbar:** Search input, Type pills (`All`, `Binders`, `Boxes`, `Vaults`), Sort dropdown, `Table | Grid` view toggle, and **`+ New Binder / Box`** button (`CollectionModal`).
- **Row / Card Actions:** `View Cards →` (`/collection?binder=<id>`), **Edit** pencil (`CollectionModal` in edit mode), and **Delete** trash.

### Transactions (`/transactions`, `src/components/TransactionsView.tsx`)
- **Subtitle:** `Track card purchases, sales, and realized profit & loss`
- **KPI Strip:** Total Purchased (`N` cards), Sales Proceeds (`N` sold), Sold Cost Basis, Realized Profit / Loss (net of fees & shipping; neutral `$0.00` when 0 sales).
- **Tabs & Search:** `All Activity (<N>)`, `Sales (<N>)`, `Purchases (<N>)`, plus text search (`cardName`, `setName`, `platform`, `category`).
- **Row Actions & Empty States:** Card names link directly to `/collection?cardId=<id>` (opening `CardDetailDrawer`); `Sales (0)` empty state includes a `Go to Collection →` link; `Sales` rows include a Delete sale button.
- **Pagination (`CollectionPaginationBar.tsx`):** `25 / 50 / 100 / All` (`itemLabel="transactions"`), resetting to page `1` on tab or search change.

### Data & Sync (`/data`, `src/components/DataSyncView.tsx`)
- **Subtitle:** `CSV import/export, JSON vault backups, offline set catalogs, and price sync`
- **Tabs:**
  - `CSV Import & Export`: Opens `CsvImportModal` (with saved mapping presets) and `CsvExportModal`.
  - `Vault Backup`: Download full JSON backup or restore (`merge` / `replace`).
  - `Set Catalogs` (`SetCatalogManager.tsx`): Sync directory, cache/refresh checklists, or create custom sets.
  - `Price Sync`: Trigger full-vault background `price_sync` job with live job status polling.

### Notifications (`/notifications`, `src/components/NotificationsView.tsx`)
- **Subtitle:** `<N> unread alert(s) across your vault`
- **Header Action:** `Mark All Read` (when `unreadCount > 0`).
- **Tabs & Bulk Bar:** `Unread`, `Read`, `Saved`, `Deleted`, `Select all`, bulk actions (`Mark Read`/`Unread`, `Save`/`Unsave`, `Delete`, `Restore`, `Delete Forever`), and **Purge All Deleted**.
- **Alert Card Actions:** `View Card` (`/collection?cardId=<id>`), `Mark read`, `Save`, `Delete`.

### Configuration (`/settings`, `src/components/SettingsView.tsx`)
- **Subtitle:** `Manage games, pricing sources, AI scanner, alerts, and MCP access`
- **Tabs:**
  - `Pricing`: Preferred marketplace filter, auto price snapshot, daily sync toggle, `Run manual sync in Data & Sync →` link, and API key inputs (`The Card API`, `JustTCG`).
  - `Games`: Enable/disable built-in categories and add custom categories.
  - `AI Scanner`: Configure `Gemini` / `OpenAI` keys for `/api/scan/analyze`.
  - `Alerts`: Weekly digest, price pop/drop %, stale sync days, and external channels (Discord, `ntfy.sh`, Pushover) with `Send Test Alert`.
  - `MCP / AI` (`McpTokensSection.tsx`): Create/copy/revoke SHA-256 hashed Bearer tokens (`Read-Only` or `Read & Write`) and copy Streamable HTTP `mcpServers` config.
  - `Usage`: Local feature usage counters.

---

## 3. Core Process Flows

```mermaid
flowchart LR
    A["Sidebar: Add Card / Scan"] --> B{"AddEditCardModal / WebcamScanner"}
    B -->|"Matching owned card"| C["Increment quantity (POST /api/cards)"]
    B -->|"New card"| D["Insert card + snapshot"]
    C --> E["Collection (/collection)"]
    D --> E
    E -->|"Click card"| F["CardDetailDrawer"]
    F -->|"Grade EV"| G["Grading EV Calculator"]
    F -->|"Log Sale"| H["Record Sale -> /transactions"]
    E -->|"Trash icon / Bulk Delete"| I["Delete Confirmation Dialog"]
    I -->|"Confirm"| J["DELETE /api/cards + refresh slice"]
```

```mermaid
flowchart TD
    S["Configuration (/settings -> MCP / AI)"] -->|"Create Token (read / write)"| T["Copy wx_... Bearer Token"]
    T -->|"Configure AI Client"| U["POST /api/mcp (Streamable HTTP)"]
    U -->|"authenticateMcpBearer"| V{"Scope Check"}
    V -->|"read"| W["search_cards, get_portfolio_summary, get_binders, get_vault_insights, build_trade_bundle, estimate_grading_ev"]
    V -->|"write"| X["+ upsert_card, update_card, log_sale"]
```
