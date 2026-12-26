"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CardRow, CollectionRow } from "@/db/schema";
import { isOwnedCardStatus, matchesTriageFilter } from "@/lib/cardConstants";
import { fetchNotificationsOnce } from "@/lib/notificationsClient";
import { runBackgroundJob } from "@/lib/pollJob";
import type { DailySyncSummary } from "@/lib/priceSync";
import { formatCents } from "@/lib/portfolio";
import type { BatchEditOptions, BatchEditPatch } from "../BulkActionsBar";
import type { InlineCardPatch } from "../CollectionTable";

export interface InlineUndoEntry {
  cardId: string;
  cardName: string;
  summary: string;
  prevQuantity: number;
  prevCostBasisCents: number;
  prevCostBasisSource: CardRow["costBasisSource"];
}

export interface UseCollectionStateOptions {
  initialCards: CardRow[];
  initialTotal?: number;
  collections: CollectionRow[];
  initialCategory: string;
  initialBinder: string;
  initialSort: string;
  initialDetailCard: CardRow | null;
  activeCategories?: string[];
}

export function useCollectionState({
  initialCards,
  initialTotal,
  collections,
  initialCategory,
  initialBinder,
  initialSort,
  initialDetailCard,
  activeCategories,
}: UseCollectionStateOptions) {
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
  const [inlineUndo, setInlineUndo] = useState<InlineUndoEntry | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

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
  }, [
    serverPaginated,
    cards,
    search,
    categoryFilter,
    conditionFilter,
    statusFilter,
    collectionFilter,
    triageFilter,
    sortBy,
  ]);

  const totalCount = serverPaginated ? serverTotal : filteredCards.length;
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedCards = useMemo(() => {
    if (serverPaginated) return cards;
    if (pageSize === 0) return filteredCards;
    const start = (safePage - 1) * pageSize;
    return filteredCards.slice(start, start + pageSize);
  }, [cards, filteredCards, pageSize, safePage, serverPaginated]);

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
    if (nextUrl === lastFetchedUrlRef.current) return;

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
      } finally {
        if (!ignore) setIsFetching(false);
      }
    };

    const timer = delayMs > 0 ? setTimeout(runFetch, delayMs) : null;
    if (delayMs === 0) void runFetch();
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
      if (!res.ok) throw new Error(data.error || fallbackError);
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
    setBulkMessage(
      prefixMessage ? `${prefixMessage} Syncing prices…` : "Syncing selected card prices…"
    );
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
      await runBulkRequest({ cardIds, action: "edit", ...patch });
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
      if (!res.ok) throw new Error(data.error || "Bulk edit failed");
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
    await runBulkRequest({ cardIds: Array.from(selectedIds), action: "delete" });
  }

  function dismissInlineUndo() {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setInlineUndo(null);
  }

  async function handleInlineSave(card: CardRow, patch: InlineCardPatch) {
    const qtyChanged = patch.quantity !== undefined && patch.quantity !== card.quantity;
    const costChanged =
      patch.costBasisCents !== undefined && patch.costBasisCents !== card.costBasisCents;
    if (!qtyChanged && !costChanged) return;

    const editSource =
      qtyChanged && costChanged
        ? "inline-both"
        : qtyChanged
          ? "inline-qty"
          : "inline-cost";

    const payload: Record<string, unknown> = {};
    if (qtyChanged) payload.quantity = patch.quantity;
    if (costChanged) payload.costBasisCents = patch.costBasisCents;

    const parts: string[] = [];
    if (qtyChanged && patch.quantity !== undefined) {
      parts.push(`qty ${card.quantity} → ${patch.quantity}`);
    }
    if (costChanged && patch.costBasisCents !== undefined) {
      parts.push(`cost ${formatCents(card.costBasisCents)} → ${formatCents(patch.costBasisCents)}`);
    }

    const prevSnapshot: InlineUndoEntry = {
      cardId: card.id,
      cardName: card.name,
      summary: `Updated "${card.name}": ${parts.join(", ")}`,
      prevQuantity: card.quantity,
      prevCostBasisCents: card.costBasisCents,
      prevCostBasisSource: card.costBasisSource,
    };

    setCards((prev) =>
      prev.map((c) =>
        c.id === card.id
          ? {
              ...c,
              ...(qtyChanged && patch.quantity !== undefined ? { quantity: patch.quantity } : {}),
              ...(costChanged && patch.costBasisCents !== undefined
                ? { costBasisCents: patch.costBasisCents }
                : {}),
            }
          : c
      )
    );

    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(card.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Waxly-Edit-Source": editSource,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = (await res.json()) as { card?: CardRow };
        if (data.card) {
          // Preserve previous updatedAt in local list so default "recent" sort keeps the edited row in place
          setCards((prev) =>
            prev.map((c) => (c.id === card.id ? { ...data.card!, updatedAt: c.updatedAt } : c))
          );
        }
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        setInlineUndo(prevSnapshot);
        undoTimerRef.current = setTimeout(() => {
          setInlineUndo(null);
          undoTimerRef.current = null;
        }, 8_000);
      } else {
        setCards((prev) =>
          prev.map((c) =>
            c.id === card.id
              ? {
                  ...c,
                  quantity: prevSnapshot.prevQuantity,
                  costBasisCents: prevSnapshot.prevCostBasisCents,
                  costBasisSource: prevSnapshot.prevCostBasisSource,
                }
              : c
          )
        );
        await refreshCards();
      }
    } catch {
      setCards((prev) =>
        prev.map((c) =>
          c.id === card.id
            ? {
                ...c,
                quantity: prevSnapshot.prevQuantity,
                costBasisCents: prevSnapshot.prevCostBasisCents,
                costBasisSource: prevSnapshot.prevCostBasisSource,
              }
            : c
        )
      );
    }
  }

  async function handleUndoInlineEdit() {
    if (!inlineUndo || undoBusy) return;
    const entry = inlineUndo;
    setUndoBusy(true);
    dismissInlineUndo();
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(entry.cardId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: entry.prevQuantity,
          costBasisCents: entry.prevCostBasisCents,
          costBasisSource: entry.prevCostBasisSource,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { card?: CardRow };
        if (data.card) {
          setCards((prev) =>
            prev.map((c) => (c.id === entry.cardId ? { ...data.card!, updatedAt: c.updatedAt } : c))
          );
        }
      } else {
        await refreshCards();
      }
    } finally {
      setUndoBusy(false);
    }
  }

  function requestDelete(id: string) {
    const target = cards.find((c) => c.id === id) ?? null;
    if (target) setPendingDeleteCard(target);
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
      if (detailCard?.id === target.id) setDetailCard(null);
      setCards((prev) => prev.filter((c) => c.id !== target.id));
      setServerTotal((prev) => Math.max(0, prev - 1));
      if (serverPaginated) {
        if (cards.length === 1 && safePage > 1) {
          setPage(safePage - 1);
        } else {
          await refreshCards();
        }
      } else {
        router.refresh();
      }
    } catch {
      setBulkMessage("Network error deleting card.");
    } finally {
      setDeleting(false);
    }
  }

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

  const toolbarCategories = useMemo(() => {
    const owned = cards.map((c) => c.category);
    return Array.from(new Set([...(activeCategories ?? []), ...owned]));
  }, [activeCategories, cards]);

  return {
    cards,
    isFetching,
    search,
    categoryFilter,
    conditionFilter,
    statusFilter,
    collectionFilter,
    triageFilter,
    sortBy,
    pageSize,
    setPage,
    setPageSize,
    selectedIds,
    setSelectedIds,
    bulkBusy,
    bulkMessage,
    detailCard,
    setDetailCard,
    editingCard,
    setEditingCard,
    pendingDeleteCard,
    setPendingDeleteCard,
    showBulkDeleteConfirm,
    setShowBulkDeleteConfirm,
    deleting,
    alertCardIds,
    collectionNamesById,
    totalCount,
    totalPages,
    safePage,
    pagedCards,
    toolbarCategories,
    refreshCards,
    handleBatchEdit,
    handleBulkAction,
    confirmBulkDelete,
    handleInlineSave,
    inlineUndo,
    undoBusy,
    dismissInlineUndo,
    handleUndoInlineEdit,
    requestDelete,
    confirmSingleDelete,
    handleCategoryFilterChange,
    handleSearchChange,
    handleCollectionFilterChange,
    handleConditionFilterChange,
    handleStatusFilterChange,
    handleTriageFilterChange,
    handleSortByChange,
  };
}
