"use client";

import { useState } from "react";
import { ImagePlus, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CollectionRow } from "@/db/schema";
import {
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CONDITIONS,
  type CardCondition,
  type CardStatus,
} from "@/lib/cardConstants";

export interface BatchEditPatch {
  collectionId?: string | null;
  condition?: CardCondition;
  status?: CardStatus;
}

export interface BatchEditOptions {
  resyncPrices?: boolean;
}

interface BulkActionsBarProps {
  selectedCount: number;
  collections: CollectionRow[];
  bulkBusy: boolean;
  onBatchEdit: (patch: BatchEditPatch, options?: BatchEditOptions) => void | Promise<void>;
  onAction: (action: "sync" | "fill_images" | "delete") => void;
  onClear: () => void;
}

const KEEP_CURRENT = "__keep__";
const UNASSIGNED = "__unassigned__";
const BATCH_STATUSES = CARD_STATUSES.filter((st) => st !== "sold");

export function BulkActionsBar({
  selectedCount,
  collections,
  bulkBusy,
  onBatchEdit,
  onAction,
  onClear,
}: BulkActionsBarProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [targetBinder, setTargetBinder] = useState(KEEP_CURRENT);
  const [targetCondition, setTargetCondition] = useState(KEEP_CURRENT);
  const [targetStatus, setTargetStatus] = useState(KEEP_CURRENT);
  const [resyncAfterSave, setResyncAfterSave] = useState(false);

  if (selectedCount === 0) return null;

  const hasChanges =
    targetBinder !== KEEP_CURRENT ||
    targetCondition !== KEEP_CURRENT ||
    targetStatus !== KEEP_CURRENT;
  const canSubmit = hasChanges || resyncAfterSave;

  function openDialog() {
    setTargetBinder(KEEP_CURRENT);
    setTargetCondition(KEEP_CURRENT);
    setTargetStatus(KEEP_CURRENT);
    setResyncAfterSave(false);
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const patch: BatchEditPatch = {};
    if (targetBinder !== KEEP_CURRENT) {
      patch.collectionId = targetBinder === UNASSIGNED ? null : targetBinder;
    }
    if (targetCondition !== KEEP_CURRENT) {
      patch.condition = targetCondition as CardCondition;
    }
    if (targetStatus !== KEEP_CURRENT) {
      patch.status = targetStatus as CardStatus;
    }
    const shouldResync = resyncAfterSave;
    setDialogOpen(false);
    if (shouldResync) {
      await onBatchEdit(patch, { resyncPrices: true });
    } else {
      await onBatchEdit(patch);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-amber-400/20 bg-amber-400/5 px-5 py-3 text-xs">
        <span className="font-semibold text-amber-700 dark:text-amber-300">
          {selectedCount} selected
        </span>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={bulkBusy}
          onClick={openDialog}
          className="h-7 gap-1.5 text-xs"
        >
          <Pencil className="h-3 w-3" />
          Batch Edit
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={bulkBusy}
          onClick={() => onAction("sync")}
          className="h-7 gap-1.5 border-amber-400/40 text-xs text-amber-700 hover:border-amber-400 dark:text-amber-300"
        >
          <RefreshCw className="h-3 w-3" />
          Sync Prices
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={bulkBusy}
          onClick={() => onAction("fill_images")}
          className="h-7 gap-1.5 text-xs"
        >
          <ImagePlus className="h-3 w-3" />
          Fill Images
        </Button>

        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={bulkBusy}
          onClick={() => onAction("delete")}
          className="h-7 gap-1.5 text-xs"
        >
          <Trash2 className="h-3 w-3" />
          Delete
        </Button>

        <button
          type="button"
          onClick={onClear}
          className="ms-auto text-muted-foreground hover:text-foreground"
        >
          Clear
        </button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Batch Edit ({selectedCount} selected)</DialogTitle>
              <DialogDescription>
                Only fields you change below will be updated on the selected cards.
              </DialogDescription>
            </DialogHeader>

            <div className="my-4 space-y-3">
              <div>
                <label
                  htmlFor="batch-binder-select"
                  className="mb-1 block text-xs font-medium text-foreground/90"
                >
                  Binder / Box
                </label>
                <select
                  id="batch-binder-select"
                  value={targetBinder}
                  onChange={(e) => setTargetBinder(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value={KEEP_CURRENT}>Keep current</option>
                  <option value={UNASSIGNED}>Loose / Unassigned</option>
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="batch-condition-select"
                  className="mb-1 block text-xs font-medium text-foreground/90"
                >
                  Condition
                </label>
                <select
                  id="batch-condition-select"
                  value={targetCondition}
                  onChange={(e) => setTargetCondition(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value={KEEP_CURRENT}>Keep current</option>
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="batch-status-select"
                  className="mb-1 block text-xs font-medium text-foreground/90"
                >
                  Status
                </label>
                <select
                  id="batch-status-select"
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value={KEEP_CURRENT}>Keep current</option>
                  {BATCH_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {CARD_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={resyncAfterSave}
                  onChange={(e) => setResyncAfterSave(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-amber-500"
                />
                <span>Resync market prices for selected cards after saving</span>
              </label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={bulkBusy || !canSubmit}>
                {bulkBusy ? "Applying..." : resyncAfterSave && !hasChanges ? "Resync Prices" : "Apply Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
