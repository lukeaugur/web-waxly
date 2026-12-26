"use client";

import dynamic from "next/dynamic";
import { RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CardRow, CollectionRow } from "@/db/schema";
import type { CustomCategoryDef } from "@/lib/cardConstants";
import { AppShell } from "./AppShell";
import { BulkActionsBar } from "./BulkActionsBar";
import { CollectionPaginationBar } from "./CollectionPaginationBar";
import { CollectionTable } from "./CollectionTable";
import { CollectionToolbar } from "./CollectionToolbar";
import { useCollectionState } from "./collection/useCollectionState";

const CardDetailDrawer = dynamic(
  () => import("./CardDetailDrawer").then((m) => m.CardDetailDrawer),
  { ssr: false }
);

interface CollectionViewProps {
  initialCards: CardRow[];
  initialTotal?: number;
  collections: CollectionRow[];
  initialCategory?: string;
  initialBinder?: string;
  initialSort?: string;
  initialDetailCard?: CardRow | null;
  activeCategories?: string[];
  customCategories?: CustomCategoryDef[];
}

export function CollectionView({
  initialCards,
  initialTotal,
  collections,
  initialCategory = "all",
  initialBinder = "all",
  initialSort = "recent",
  initialDetailCard = null,
  activeCategories,
  customCategories = [],
}: CollectionViewProps) {
  const state = useCollectionState({
    initialCards,
    initialTotal,
    collections,
    initialCategory,
    initialBinder,
    initialSort,
    initialDetailCard,
    activeCategories,
  });

  return (
    <AppShell
      title="Collection"
      needsSetup={false}
      subtitle={`Search, filter, and manage your ${state.totalCount} owned cards`}
      collections={collections}
      existingCards={state.cards}
      enableRemoteDuplicateCheck
      editCard={state.editingCard}
      onEditCardClose={() => state.setEditingCard(null)}
      onCardsChanged={state.refreshCards}
    >
      <Card className="overflow-hidden gap-0 py-0">
        <CollectionToolbar
          categoryFilter={state.categoryFilter}
          onCategoryFilterChange={state.handleCategoryFilterChange}
          activeCategories={state.toolbarCategories}
          customCategories={customCategories}
          search={state.search}
          onSearchChange={state.handleSearchChange}
          collectionFilter={state.collectionFilter}
          onCollectionFilterChange={state.handleCollectionFilterChange}
          collections={collections}
          conditionFilter={state.conditionFilter}
          onConditionFilterChange={state.handleConditionFilterChange}
          statusFilter={state.statusFilter}
          onStatusFilterChange={state.handleStatusFilterChange}
          triageFilter={state.triageFilter}
          onTriageFilterChange={state.handleTriageFilterChange}
          sortBy={state.sortBy}
          onSortByChange={state.handleSortByChange}
        />

        <BulkActionsBar
          selectedCount={state.selectedIds.size}
          collections={collections}
          bulkBusy={state.bulkBusy}
          onBatchEdit={(patch, options) => state.handleBatchEdit(patch, options)}
          onAction={(action) => void state.handleBulkAction(action)}
          onClear={() => state.setSelectedIds(new Set())}
        />

        {state.bulkMessage && (
          <div className="border-b border-border bg-muted/40 px-5 py-2 text-xs text-amber-700 dark:text-amber-200">
            {state.bulkMessage}
          </div>
        )}

        {state.pagedCards.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-muted-foreground">
            {state.isFetching ? (
              "Loading matching cards..."
            ) : (
              <>
                No matching cards found. Click <strong className="text-foreground">Add Card</strong>{" "}
                or <strong className="text-foreground">Scan</strong> to add one.
              </>
            )}
          </div>
        ) : (
          <div className={`overflow-x-auto transition-opacity ${state.isFetching ? "opacity-60" : ""}`}>
            <CollectionTable
              cards={state.pagedCards}
              selectedIds={state.selectedIds}
              onToggleSelectAll={(checked) => {
                if (checked) {
                  state.setSelectedIds(new Set(state.pagedCards.map((c) => c.id)));
                } else {
                  state.setSelectedIds(new Set());
                }
              }}
              onToggleSelectCard={(cardId, checked) => {
                state.setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (checked) next.add(cardId);
                  else next.delete(cardId);
                  return next;
                });
              }}
              collectionNamesById={state.collectionNamesById}
              onSelectCard={state.setDetailCard}
              onInlineSave={(card, patch) => state.handleInlineSave(card, patch)}
              alertCardIds={state.alertCardIds}
              onEditCard={(card) => {
                state.setEditingCard(card);
              }}
              onDeleteCard={state.requestDelete}
            />
            <CollectionPaginationBar
              totalCount={state.totalCount}
              pageSize={state.pageSize}
              safePage={state.safePage}
              totalPages={state.totalPages}
              onPageSizeChange={(nextSize) => {
                state.setPageSize(nextSize);
                state.setPage(1);
              }}
              onPageChange={state.setPage}
            />
          </div>
        )}
      </Card>

      {state.detailCard && (
        <CardDetailDrawer
          card={state.detailCard}
          collectionName={
            state.detailCard.collectionId
              ? (state.collectionNamesById[state.detailCard.collectionId] ?? null)
              : null
          }
          onClose={() => {
            state.setDetailCard(null);
            if (typeof window !== "undefined" && window.location.search.includes("cardId=")) {
              const nextParams = new URLSearchParams(window.location.search);
              nextParams.delete("cardId");
              const qs = nextParams.toString();
              window.history.replaceState(null, "", qs ? `/collection?${qs}` : "/collection");
            }
          }}
          onEdit={(card) => {
            state.setDetailCard(null);
            state.setEditingCard(card);
          }}
          onCardUpdated={async (updated) => {
            state.setDetailCard(updated);
            await state.refreshCards();
          }}
          onCardSold={async () => {
            await state.refreshCards();
          }}
        />
      )}

      <Dialog
        open={Boolean(state.pendingDeleteCard)}
        onOpenChange={(open) => {
          if (!open && !state.deleting) state.setPendingDeleteCard(null);
        }}
      >
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete card?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{state.pendingDeleteCard?.name}</strong>? This
              will permanently remove it and its price history from your vault.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={state.deleting}
              onClick={() => state.setPendingDeleteCard(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={state.deleting}
              onClick={() => void state.confirmSingleDelete()}
            >
              {state.deleting ? "Deleting..." : "Delete card"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={state.showBulkDeleteConfirm} onOpenChange={state.setShowBulkDeleteConfirm}>
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {state.selectedIds.size} selected card(s)?</DialogTitle>
            <DialogDescription>
              This will permanently remove the selected cards and their price history from your
              vault.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={state.bulkBusy}
              onClick={() => state.setShowBulkDeleteConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={state.bulkBusy}
              onClick={() => void state.confirmBulkDelete()}
            >
              {state.bulkBusy ? "Deleting..." : "Delete cards"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {state.inlineUndo && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex max-w-md items-center gap-3 rounded-lg border border-amber-500/35 bg-card px-4 py-2.5 text-sm text-foreground shadow-lg"
        >
          <span className="truncate">{state.inlineUndo.summary}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={state.undoBusy}
            onClick={() => void state.handleUndoInlineEdit()}
            className="h-7 shrink-0 gap-1.5 border-amber-500/40 px-2.5 text-xs text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo
          </Button>
          <button
            type="button"
            aria-label="Dismiss undo notice"
            onClick={state.dismissInlineUndo}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </AppShell>
  );
}
