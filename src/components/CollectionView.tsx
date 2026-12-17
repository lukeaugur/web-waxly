"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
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
import { isOwnedCardStatus, matchesTriageFilter } from "@/lib/cardConstants";
import { fetchNotificationsOnce } from "@/lib/notificationsClient";
import { runBackgroundJob } from "@/lib/pollJob";
import type { DailySyncSummary } from "@/lib/priceSync";
import { AppShell } from "./AppShell";
import { BulkActionsBar, type BatchEditOptions, type BatchEditPatch } from "./BulkActionsBar";
const CardDetailDrawer = dynamic(
  () => import("./CardDetailDrawer").then((m) => m.CardDetailDrawer),
  { ssr: false }
);
import { CollectionPaginationBar } from "./CollectionPaginationBar";
import { CollectionTable } from "./CollectionTable";
import { CollectionToolbar } from "./CollectionToolbar";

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
  const router = useRouter();
  const serverPaginated = initialTotal !== undefined;
  const [cards, setCards] = useState<CardRow[]>(initialCards);
  const [serverTotal, setServerTotal] = useState<number>(initialTotal ?? initialCards.length);
  const [isFetching, setIsFetching] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [conditionFilter, setConditionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [collectionFilter, setCollectionFilter] = useState(initialBinder);
  const [triageFilter, setTriageFilter] = useState("all");
  const [sortBy, setSortBy] = useState(initialSort);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);

  const [detailCard, setDetailCard] = useState<CardRow | null>(initialDetailCard);
  const [editingCard, setEditingCard] = useState<CardRow | null>(null);
  const [pendingDeleteCard, setPendingDeleteCard] = useState<CardRow | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [alertCardIds, setAlertCardIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let ignore = false;
    void fetchNotificationsOnce().then((data) => {
      if (!ignore && Array.isArray(data?.unreadCardIds)) {
        setAlertCardIds(new Set(data.unreadCardIds));
      }
    });
    return () => {
      ignore = true;
    };
  }, []);

  const collectionNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of collections) map[c.id] = c.name;
    return map;
  }, [collections]);

  const filteredCards = useMemo(() => {
    if (serverPaginated) return cards;
    const q = search.trim().toLowerCase();
    const list = cards.filter((c) => {
      if (categoryFilter !== "all" && c.category !== categoryFilter) return false;
      if (conditionFilter !== "all" && c.condition !== conditionFilter) return false;
      if (statusFilter === "all" && !isOwnedCardStatus(c.status)) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (collectionFilter === "unassigned" && c.collectionId !== null) return false;
      if (
        collectionFilter !== "all" &&
        collectionFilter !== "unassigned" &&
        c.collectionId !== collectionFilter
      ) {
        return false;
      }
      if (!matchesTriageFilter(c, triageFilter)) return false;
      if (q) {
        const hay = `${c.name} ${c.setName} ${c.attributes} ${c.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "value") {
        return b.marketValueCents * b.quantity - a.marketValueCents * a.quantity;
      }
      if (sortBy === "gain") {
        return (
          (b.marketValueCents - b.costBasisCents) * b.quantity -
          (a.marketValueCents - a.costBasisCents) * a.quantity
        );
      }
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return b.updatedAt - a.updatedAt;
    });
  }, [serverPaginated, cards, search, categoryFilter, conditionFilter, statusFilter, collectionFilter, triageFilter, sortBy]);

  async function executeBulkFetch<TResponse extends { error?: string }>(
    url: string,
    payload: Record<string, unknown>,
    formatSuccess: (data: TResponse) => string,
    fallbackError: string
  ) {
    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as TResponse;
      if (!res.ok) {
        throw new Error(data.error || fallbackError);
      }
      setBulkMessage(formatSuccess(data));
      setSelectedIds(new Set());
      await refreshCards();
    } catch (err) {
      setBulkMessage(err instanceof Error ? err.message : fallbackError);
    } finally {
      setBulkBusy(false);
    }
  }

  async function runBulkRequest(payload: Record<string, unknown>, isSync = false) {
    await executeBulkFetch<{
      affected?: number;
      updated?: number;
      noData?: number;
      errors?: number;
      error?: string;
    }>(
      "/api/cards/bulk",
      payload,
      (data) =>
        isSync
          ? `Synced: ${data.updated ?? 0} updated, ${data.noData ?? 0} no data, ${data.errors ?? 0} errors.`
          : `Updated ${data.affected ?? selectedIds.size} card(s).`,
      "Bulk action failed"
    );
  }

  async function runTrackedPriceSync(cardIds: string[], prefixMessage?: string) {
    setBulkBusy(true);
    setBulkMessage(prefixMessage ? `${prefixMessage} Syncing prices…` : "Syncing selected card prices…");
    try {
      const summary = await runBackgroundJob<DailySyncSummary>("price_sync", {
        cardIds,
        force: true,
      });
      const syncText = `Synced: ${summary.updated ?? 0} updated, ${summary.skipped ?? 0} skipped${summary.failed ? `, ${summary.failed} failed` : ""}.`;
      setBulkMessage(prefixMessage ? `${prefixMessage} ${syncText}` : syncText);
      setSelectedIds(new Set());
      await refreshCards();
    } catch (err) {
      setBulkMessage(err instanceof Error ? err.message : "Price sync failed");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBatchEdit(patch: BatchEditPatch, options?: BatchEditOptions) {
    if (selectedIds.size === 0) return;
    const cardIds = Array.from(selectedIds);
    const hasFieldChanges = Object.keys(patch).length > 0;

    if (!hasFieldChanges && options?.resyncPrices) {
      await runTrackedPriceSync(cardIds);
      return;
    }

    if (!options?.resyncPrices) {
      await runBulkRequest({
        cardIds,
        action: "edit",
        ...patch,
      });
      return;
    }

    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const res = await fetch("/api/cards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardIds, action: "edit", ...patch }),
      });
      const data = (await res.json()) as { affected?: number; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Bulk edit failed");
      }
      await runTrackedPriceSync(cardIds, `Updated ${data.affected ?? cardIds.length} card(s).`);
    } catch (err) {
      setBulkMessage(err instanceof Error ? err.message : "Bulk edit failed");
      setBulkBusy(false);
    }
  }

  async function handleBulkAction(action: "sync" | "fill_images" | "delete") {
    if (selectedIds.size === 0) return;
    if (action === "delete") {
      setShowBulkDeleteConfirm(true);
      return;
    }
    if (action === "fill_images") {
      await executeBulkFetch<{
        summary?: { updated: number; skipped: number; processed: number };
        error?: string;
      }>(
        "/api/images/backfill",
        { cardIds: Array.from(selectedIds) },
        (data) => {
          if (!data.summary) throw new Error("Image backfill failed");
          return `Images: ${data.summary.updated} updated, ${data.summary.skipped} skipped.`;
        },
        "Image backfill failed"
      );
      return;
    }
    await runTrackedPriceSync(Array.from(selectedIds));
  }

  async function confirmBulkDelete() {
    setShowBulkDeleteConfirm(false);
    await runBulkRequest({
      cardIds: Array.from(selectedIds),
      action: "delete",
    });
  }

  const totalCount = serverPaginated ? serverTotal : filteredCards.length;
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedCards = useMemo(() => {
    if (serverPaginated) return cards;
    if (pageSize === 0) return filteredCards;
    const start = (safePage - 1) * pageSize;
    return filteredCards.slice(start, start + pageSize);
  }, [cards, filteredCards, pageSize, safePage, serverPaginated]);

  const handleCategoryFilterChange = useCallback((next: string) => {
    setCategoryFilter(next);
    setPage(1);
  }, []);

  const handleSearchChange = useCallback((next: string) => {
    setSearch(next);
    setPage(1);
  }, []);

  const handleCollectionFilterChange = useCallback((next: string) => {
    setCollectionFilter(next);
    setPage(1);
  }, []);

  const handleConditionFilterChange = useCallback((next: string) => {
    setConditionFilter(next);
    setPage(1);
  }, []);

  const handleStatusFilterChange = useCallback((next: string) => {
    setStatusFilter(next);
    setPage(1);
  }, []);

  const handleTriageFilterChange = useCallback((next: string) => {
    setTriageFilter(next);
    setPage(1);
  }, []);

  const handleSortByChange = useCallback((next: string) => {
    setSortBy(next);
    setPage(1);
  }, []);

  const buildCardsQueryUrl = useCallback(
    (limitOverride?: number, offsetOverride?: number) => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (conditionFilter !== "all") params.set("condition", conditionFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (collectionFilter !== "all") params.set("collectionId", collectionFilter);
      if (triageFilter !== "all") params.set("triage", triageFilter);
      if (sortBy !== "recent") params.set("sort", sortBy);
      const rawLim = limitOverride ?? pageSize;
      const lim = rawLim === 0 ? 250 : rawLim;
      const off = offsetOverride ?? (safePage - 1) * lim;
      params.set("limit", String(lim));
      params.set("offset", String(off));
      return `/api/cards?${params.toString()}`;
    },
    [
      search,
      categoryFilter,
      conditionFilter,
      statusFilter,
      collectionFilter,
      triageFilter,
      sortBy,
      pageSize,
      safePage,
    ]
  );

  const lastFetchedUrlRef = useRef<string | null>(null);
  const prevSearchRef = useRef<string>(search);

  useEffect(() => {
    if (!serverPaginated) return;
    const nextUrl = buildCardsQueryUrl();
    if (lastFetchedUrlRef.current === null) {
      lastFetchedUrlRef.current = nextUrl;
      return;
    }
    if (nextUrl === lastFetchedUrlRef.current) {
      return;
    }

    const searchChanged = prevSearchRef.current !== search;
    prevSearchRef.current = search;
    const delayMs = searchChanged ? 150 : 0;

    let ignore = false;
    const controller = new AbortController();
    const runFetch = async () => {
      setIsFetching(true);
      try {
        const res = await fetch(nextUrl, { signal: controller.signal });
        if (!res.ok || ignore) return;
        const data = (await res.json()) as { cards: CardRow[]; total?: number };
        if (ignore) return;
        lastFetchedUrlRef.current = nextUrl;
        setCards(data.cards);
        if (typeof data.total === "number") setServerTotal(data.total);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Ignore transient query errors
      } finally {
        if (!ignore) setIsFetching(false);
      }
    };

    const timer = delayMs > 0 ? setTimeout(runFetch, delayMs) : null;
    if (delayMs === 0) {
      void runFetch();
    }
    return () => {
      ignore = true;
      if (timer) clearTimeout(timer);
      controller.abort();
    };
  }, [serverPaginated, buildCardsQueryUrl, search]);

  async function refreshCards() {
    const res = await fetch(serverPaginated ? buildCardsQueryUrl() : "/api/cards");
    if (res.ok) {
      const data = (await res.json()) as { cards: CardRow[]; total?: number };
      setCards(data.cards);
      if (typeof data.total === "number") setServerTotal(data.total);
    }
    router.refresh();
  }

  async function handleQuantityStep(card: CardRow, delta: number) {
    const nextQty = Math.max(1, card.quantity + delta);
    if (nextQty === card.quantity) return;

    setCards((prev) =>
      prev.map((c) => (c.id === card.id ? { ...c, quantity: nextQty } : c))
    );
    const res = await fetch(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: nextQty }),
    });
    if (res.ok) {
      const data = (await res.json()) as { card?: CardRow };
      if (data.card) {
        setCards((prev) => prev.map((c) => (c.id === card.id ? data.card! : c)));
      }
      router.refresh();
    } else {
      await refreshCards();
    }
  }

  function requestDelete(id: string) {
    const target = cards.find((c) => c.id === id) ?? null;
    if (target) {
      setPendingDeleteCard(target);
    }
  }

  async function confirmSingleDelete() {
    if (!pendingDeleteCard) return;
    const target = pendingDeleteCard;
    setDeleting(true);
    setBulkMessage(null);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setBulkMessage(body?.error || "Failed to delete card.");
        return;
      }
      setPendingDeleteCard(null);
      setSelectedIds((prev) => {
        if (!prev.has(target.id)) return prev;
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
      if (detailCard?.id === target.id) {
        setDetailCard(null);
      }
      setCards((prev) => prev.filter((c) => c.id !== target.id));
      setServerTotal((prev) => Math.max(0, prev - 1));
      if (serverPaginated) {
        await refreshCards();
      } else {
        router.refresh();
      }
    } catch {
      setBulkMessage("Network error deleting card.");
    } finally {
      setDeleting(false);
    }
  }

  const toolbarCategories = useMemo(() => {
    const owned = cards.map((c) => c.category);
    return Array.from(new Set([...(activeCategories ?? []), ...owned]));
  }, [activeCategories, cards]);

  return (
    <AppShell
      title="Collection"
      needsSetup={false}
      subtitle={`Search, filter, and manage your ${totalCount} owned cards`}
      collections={collections}
      existingCards={cards}
      enableRemoteDuplicateCheck
      editCard={editingCard}
      onEditCardClose={() => setEditingCard(null)}
      onCardsChanged={refreshCards}
    >
      <Card className="overflow-hidden py-0 gap-0">
        <CollectionToolbar
          categoryFilter={categoryFilter}
          onCategoryFilterChange={handleCategoryFilterChange}
          activeCategories={toolbarCategories}
          customCategories={customCategories}
          search={search}
          onSearchChange={handleSearchChange}
          collectionFilter={collectionFilter}
          onCollectionFilterChange={handleCollectionFilterChange}
          collections={collections}
          conditionFilter={conditionFilter}
          onConditionFilterChange={handleConditionFilterChange}
          statusFilter={statusFilter}
          onStatusFilterChange={handleStatusFilterChange}
          triageFilter={triageFilter}
          onTriageFilterChange={handleTriageFilterChange}
          sortBy={sortBy}
          onSortByChange={handleSortByChange}
        />

        <BulkActionsBar
          selectedCount={selectedIds.size}
          collections={collections}
          bulkBusy={bulkBusy}
          onBatchEdit={(patch, options) => handleBatchEdit(patch, options)}
          onAction={(action) => void handleBulkAction(action)}
          onClear={() => setSelectedIds(new Set())}
        />

        {bulkMessage && (
          <div className="border-b border-border bg-muted/40 px-5 py-2 text-xs text-amber-700 dark:text-amber-200">
            {bulkMessage}
          </div>
        )}

        {pagedCards.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-muted-foreground">
            {isFetching ? (
              "Loading matching cards..."
            ) : (
              <>
                No matching cards found. Click <strong className="text-foreground">Add Card</strong> or{" "}
                <strong className="text-foreground">Scan Card</strong> to add one.
              </>
            )}
          </div>
        ) : (
          <div className={`overflow-x-auto transition-opacity ${isFetching ? "opacity-60" : ""}`}>
            <CollectionTable
              cards={pagedCards}
              selectedIds={selectedIds}
              onToggleSelectAll={(checked) => {
                if (checked) {
                  setSelectedIds(new Set(pagedCards.map((c) => c.id)));
                } else {
                  setSelectedIds(new Set());
                }
              }}
              onToggleSelectCard={(cardId, checked) => {
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (checked) next.add(cardId);
                  else next.delete(cardId);
                  return next;
                });
              }}
              collectionNamesById={collectionNamesById}
              onSelectCard={setDetailCard}
              onQuantityStep={(card, delta) => void handleQuantityStep(card, delta)}
              alertCardIds={alertCardIds}
              onEditCard={(card) => {
                setEditingCard(card);
              }}
              onDeleteCard={requestDelete}
            />
            <CollectionPaginationBar
              totalCount={totalCount}
              pageSize={pageSize}
              safePage={safePage}
              totalPages={totalPages}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              onPageChange={setPage}
            />
          </div>
        )}
      </Card>

      {detailCard && (
        <CardDetailDrawer
          card={detailCard}
          collectionName={
            detailCard.collectionId ? collectionNamesById[detailCard.collectionId] ?? null : null
          }
          onClose={() => {
            setDetailCard(null);
            if (typeof window !== "undefined" && window.location.search.includes("cardId=")) {
              const nextParams = new URLSearchParams(window.location.search);
              nextParams.delete("cardId");
              const qs = nextParams.toString();
              window.history.replaceState(null, "", qs ? `/collection?${qs}` : "/collection");
            }
          }}
          onEdit={(card) => {
            setDetailCard(null);
            setEditingCard(card);
          }}
          onCardUpdated={async (updated) => {
            setDetailCard(updated);
            await refreshCards();
          }}
          onCardSold={async () => {
            await refreshCards();
          }}
        />
      )}

      <Dialog
        open={Boolean(pendingDeleteCard)}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDeleteCard(null);
        }}
      >
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete card?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong>{pendingDeleteCard?.name}</strong>? This will permanently remove it and its
              price history from your vault.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setPendingDeleteCard(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void confirmSingleDelete()}
            >
              {deleting ? "Deleting..." : "Delete card"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showBulkDeleteConfirm} onOpenChange={setShowBulkDeleteConfirm}>
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {selectedIds.size} selected card(s)?</DialogTitle>
            <DialogDescription>
              This will permanently remove the selected cards and their price history from your
              vault.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={bulkBusy}
              onClick={() => setShowBulkDeleteConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={bulkBusy}
              onClick={() => void confirmBulkDelete()}
            >
              {bulkBusy ? "Deleting..." : "Delete cards"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
