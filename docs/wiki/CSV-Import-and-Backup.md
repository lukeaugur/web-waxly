# CSV Import, Statuses & Full-Vault Backup

## 1. CSV Import (`CsvImportModal`)
- RFC-4180 compliant parser supporting up to 5,000 rows / 5 MB per import inside a single SQLite transaction.
- **Custom Column Mapping & Presets:** Map arbitrary CSV headers (e.g., TCGplayer, ManaBox, CollX, or custom spreadsheets) to Waxly fields and save reusable mapping presets (`csv_mapping_presets`).
- **Duplicate Merging:** Toggle duplicate detection to increment quantities on matching cards instead of creating duplicate rows.
- **CSV Export:** Export filtered views from `/collection` with selectable columns.

## 2. Card Statuses & Want List
| Status | Label | Included in Portfolio Totals? | Eligible for Price Sync? |
|---|---|---|---|
| `vaulted` | Vaulted | Yes | Yes |
| `for_trade` | For Trade | Yes | Yes |
| `listed` | Listed | Yes | Yes |
| `sold` | Sold | No (tracked in Transactions) | No |
| `wanted` | Want List | No | Yes |

## 3. Full-Vault Backup & Restore (`/data`)
- **Export Backup (`.json`):** Downloads your entire vault (`collections`, `cards`, `price_snapshots`, `sales`, and non-secret `app_settings` like CSV mapping presets). API keys and derived CLIP embeddings are intentionally excluded.
- **Restore Backup:** Supports **Merge** (upsert by ID without wiping existing cards) or **Replace** (transactional full restore).
