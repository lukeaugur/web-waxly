"use client";

import type { CollectionRow } from "@/db/schema";
import {
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CONDITIONS,
  type CardCondition,
  type CardStatus,
} from "@/lib/validation";

interface BulkActionsBarProps {
  selectedCount: number;
  collections: CollectionRow[];
  bulkBinder: string;
  onBulkBinderChange: (value: string) => void;
  bulkCondition: CardCondition;
  onBulkConditionChange: (value: CardCondition) => void;
  bulkStatus: CardStatus;
  onBulkStatusChange: (value: CardStatus) => void;
  bulkBusy: boolean;
  onAction: (action: "move" | "condition" | "status" | "sync" | "delete") => void;
  onClear: () => void;
}

export function BulkActionsBar({
  selectedCount,
  collections,
  bulkBinder,
  onBulkBinderChange,
  bulkCondition,
  onBulkConditionChange,
  bulkStatus,
  onBulkStatusChange,
  bulkBusy,
  onAction,
  onClear,
}: BulkActionsBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-amber-400/20 bg-amber-400/5 px-5 py-3 text-xs">
      <span className="font-semibold text-amber-700 dark:text-amber-300">{selectedCount} selected</span>

      <div className="flex flex-wrap items-center gap-1.5">
        <select
          value={bulkBinder}
          onChange={(e) => onBulkBinderChange(e.target.value)}
          aria-label="Bulk target binder"
          className="rounded-lg border border-input bg-background px-2 py-1 text-xs text-foreground"
        >
          <option value="">Unassigned</option>
          {collections.map((col) => (
            <option key={col.id} value={col.id}>
              {col.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={bulkBusy}
          onClick={() => onAction("move")}
          className="rounded-lg border border-input bg-card px-2.5 py-1 font-medium text-foreground hover:border-amber-400/50 disabled:opacity-50"
        >
          Move
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <select
          value={bulkCondition}
          onChange={(e) => onBulkConditionChange(e.target.value as CardCondition)}
          aria-label="Bulk target condition"
          className="rounded-lg border border-input bg-background px-2 py-1 text-xs text-foreground"
        >
          {CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={bulkBusy}
          onClick={() => onAction("condition")}
          className="rounded-lg border border-input bg-card px-2.5 py-1 font-medium text-foreground hover:border-amber-400/50 disabled:opacity-50"
        >
          Set Cond.
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <select
          value={bulkStatus}
          onChange={(e) => onBulkStatusChange(e.target.value as CardStatus)}
          aria-label="Bulk target status"
          className="rounded-lg border border-input bg-background px-2 py-1 text-xs text-foreground"
        >
          {CARD_STATUSES.map((st) => (
            <option key={st} value={st}>
              {CARD_STATUS_LABELS[st]}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={bulkBusy}
          onClick={() => onAction("status")}
          className="rounded-lg border border-input bg-card px-2.5 py-1 font-medium text-foreground hover:border-amber-400/50 disabled:opacity-50"
        >
          Set Status
        </button>
      </div>

      <button
        type="button"
        disabled={bulkBusy}
        onClick={() => onAction("sync")}
        className="rounded-lg border border-amber-400/40 bg-card px-2.5 py-1 font-medium text-amber-700 dark:text-amber-300 hover:border-amber-400 disabled:opacity-50"
      >
        Sync Prices
      </button>

      <button
        type="button"
        disabled={bulkBusy}
        onClick={() => onAction("delete")}
        className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
      >
        Delete
      </button>

      <button
        type="button"
        onClick={onClear}
        className="ml-auto text-muted-foreground hover:text-foreground"
      >
        Clear
      </button>
    </div>
  );
}
