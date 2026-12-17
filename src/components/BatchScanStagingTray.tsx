"use client";

import { Layers, Trash2 } from "lucide-react";
import type { CollectionRow } from "@/db/schema";
import type { ScannedCardDraft } from "@/lib/scanner";
import { CONDITIONS, type CardCategory, type CardCondition } from "@/lib/cardConstants";

export interface StagedScanItem extends ScannedCardDraft {
  id: string;
  collectionId?: string;
  imageUrl?: string | null;
}

export interface StagedScanPreview {
  willMerge: boolean;
  existingQuantity: number;
  imageUrl: string | null;
}

interface BatchScanStagingTrayProps {
  items: StagedScanItem[];
  collections: CollectionRow[];
  defaultCategory: CardCategory;
  batchBinderId: string;
  committing: boolean;
  previewById?: Record<string, StagedScanPreview>;
  autoAttachArtwork?: boolean;
  onAutoAttachArtworkChange?: (next: boolean) => void;
  onBatchBinderChange: (binderId: string) => void;
  onUpdateItem: (id: string, patch: Partial<StagedScanItem>) => void;
  onRemoveItem: (id: string) => void;
  onCommit: () => void;
}

/** Interactive staging tray for reviewing, editing, and bulk-committing scanned cards. */
export function BatchScanStagingTray({
  items,
  collections,
  defaultCategory,
  batchBinderId,
  committing,
  previewById = {},
  autoAttachArtwork = true,
  onAutoAttachArtworkChange,
  onBatchBinderChange,
  onUpdateItem,
  onRemoveItem,
  onCommit,
}: BatchScanStagingTrayProps) {
  if (items.length === 0) return null;

  return (
    <div className="mb-4 rounded-xl border border-border bg-background p-3">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
          <Layers className="h-3.5 w-3.5" />
          Scan Staging Tray ({items.length})
        </span>
        <div className="flex flex-wrap items-center gap-3">
          {onAutoAttachArtworkChange && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={autoAttachArtwork}
                onChange={(e) => onAutoAttachArtworkChange(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-500"
              />
              Auto-attach artwork
            </label>
          )}
          {collections.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Default Binder:</span>
              <select
                value={batchBinderId}
                onChange={(e) => onBatchBinderChange(e.target.value)}
                aria-label="Batch target binder"
                className="rounded-lg border border-input bg-card px-2.5 py-1 text-xs text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Unassigned</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
        {items.map((item, idx) => (
          <div
            key={item.id}
            className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-card p-2 text-xs sm:grid-cols-12 sm:items-center"
          >
            <input
              type="text"
              value={item.name}
              onChange={(e) => onUpdateItem(item.id, { name: e.target.value })}
              placeholder={`Card #${idx + 1} name`}
              aria-label={`Staged card ${idx + 1} name`}
              className="rounded border border-input bg-background px-2 py-1 text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-4"
            />
            <input
              type="text"
              value={item.setName ?? ""}
              onChange={(e) => onUpdateItem(item.id, { setName: e.target.value })}
              placeholder="Set"
              aria-label={`Staged card ${idx + 1} set`}
              className="rounded border border-input bg-background px-2 py-1 text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-3"
            />
            <input
              type="text"
              value={item.cardNumber ?? ""}
              onChange={(e) => onUpdateItem(item.id, { cardNumber: e.target.value })}
              placeholder="#"
              aria-label={`Staged card ${idx + 1} number`}
              className="rounded border border-input bg-background px-2 py-1 text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-1"
            />
            <select
              value={item.condition ?? "NM"}
              onChange={(e) =>
                onUpdateItem(item.id, { condition: e.target.value as CardCondition })
              }
              aria-label={`Staged card ${idx + 1} condition`}
              className="rounded border border-input bg-background px-1.5 py-1 text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-2"
            >
              {CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between gap-1 sm:col-span-2 sm:justify-end">
              {previewById[item.id] ? (
                previewById[item.id].willMerge ? (
                  <span
                    title={`Matches existing card (current qty: ${previewById[item.id].existingQuantity})`}
                    className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    +1 Qty (has {previewById[item.id].existingQuantity})
                  </span>
                ) : (
                  <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    New
                  </span>
                )
              ) : item.preGrade?.estimatedGrade ? (
                <span
                  title={item.preGrade.summary ?? "AI Pre-Grade Hint"}
                  className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                >
                  {item.preGrade.estimatedGrade}
                </span>
              ) : (
                <span className="text-[10px] uppercase text-muted-foreground">
                  {item.category ?? defaultCategory}
                </span>
              )}
              <button
                type="button"
                aria-label={`Remove queued card ${idx + 1}`}
                onClick={() => onRemoveItem(item.id)}
                className="rounded p-1 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        disabled={committing}
        onClick={onCommit}
        className="mt-3 w-full rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
      >
        {committing ? "Committing..." : `Commit All (${items.length}) to Vault`}
      </button>
    </div>
  );
}
