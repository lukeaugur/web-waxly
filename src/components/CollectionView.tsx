"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Download,
  Plus,
  Upload,
} from "lucide-react";
import type { CardRow, CollectionRow, SaleRow } from "@/db/schema";
import { cardsToCsv, type CsvExportColumn } from "@/lib/csv";
import type { CardMomentum } from "@/lib/hygiene";
import type { CardAthInfo } from "@/lib/tickerAndAth";
import {
  DEFAULT_LIQUIDATION_CONFIG,
  type LiquidationFeeConfig,
} from "@/lib/intelligence";
import { type SalesSummary } from "@/lib/portfolio";
import type { ScannedCardDraft } from "@/lib/scanner";
import {
  isOwnedCardStatus,
  type CardCondition,
  type CardStatus,
} from "@/lib/validation";
import { AddEditCardModal } from "./AddEditCardModal";
import { AppShell } from "./AppShell";
import { BulkActionsBar } from "./BulkActionsBar";
import { CardDetailDrawer } from "./CardDetailDrawer";
import { CollectionPaginationBar } from "./CollectionPaginationBar";
import { CollectionTable } from "./CollectionTable";
import { CollectionToolbar } from "./CollectionToolbar";
import { CsvExportModal } from "./CsvExportModal";
import { CsvImportModal } from "./CsvImportModal";
import { SalesLedgerPanel } from "./SalesLedgerPanel";
import { WebcamScannerModal } from "./WebcamScannerModal";

interface CollectionViewProps {
  initialCards: CardRow[];
  initialTotal?: number;
  collections: CollectionRow[];
  initialCategory?: string;
  initialBinder?: string;
  initialSort?: string;
  feeConfig?: LiquidationFeeConfig;
  momentumByCardId?: Record<string, CardMomentum>;
  athByCardId?: Record<string, CardAthInfo>;
}

export function CollectionView({
  initialCards,
  initialTotal,
  collections,
  initialCategory = "all",
  initialBinder = "all",
  initialSort = "recent",
  feeConfig = DEFAULT_LIQUIDATION_CONFIG,
  momentumByCardId = {},
  athByCardId = {},
}: CollectionViewProps) {
  const router = useRouter();
  const serverPaginated = initialTotal !== undefined;
  const [cards, setCards] = useState<CardRow[]>(initialCards);
  const [serverTotal, setServerTotal] = useState<number>(initialTotal ?? initialCards.length);
  const firstFetchRef = useRef(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [conditionFilter, setConditionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [collectionFilter, setCollectionFilter] = useState(initialBinder);
  const [sortBy, setSortBy] = useState(initialSort);
  const [valuationMode, setValuationMode] = useState<"gross" | "net">("gross");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);

  const [viewMode, setViewMode] = useState<"inventory" | "sales">("inventory");
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [salesSummary, setSalesSummary] = useState<SalesSummary | null>(null);
  const [loadingSales, setLoadingSales] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBinder, setBulkBinder] = useState("");
  const [bulkCondition, setBulkCondition] = useState<CardCondition>("NM");
  const [bulkStatus, setBulkStatus] = useState<CardStatus>("vaulted");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);

  const [detailCard, setDetailCard] = useState<CardRow | null>(null);
  const [editingCard, setEditingCard] = useState<CardRow | null>(null);
  const [scannedDraft, setScannedDraft] = useState<ScannedCardDraft | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [showCsvExportModal, setShowCsvExportModal] = useState(false);

  const collectionNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of collections) map[c.id] = c.name;
    return map;
  }, [collections]);

  const filteredCards = useMemo(() => {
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
  }, [cards, search, categoryFilter, conditionFilter, statusFilter, collectionFilter, sortBy]);

  async function refreshSales() {
    setLoadingSales(true);
    try {
      const res = await fetch("/api/sales");
      if (res.ok) {
        const data = (await res.json()) as { sales: SaleRow[]; summary: SalesSummary };
        setSales(data.sales);
        setSalesSummary(data.summary);
      }
    } finally {
      setLoadingSales(false);
    }
  }

  async function handleBulkAction(
    action: "move" | "condition" | "status" | "sync" | "delete"
  ) {
    if (selectedIds.size === 0) return;
    if (
      action === "delete" &&
      typeof window !== "undefined" &&
      !window.confirm(`Delete ${selectedIds.size} selected card(s)?`)
    ) {
      return;
    }

    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const payload = {
        cardIds: Array.from(selectedIds),
        action,
        ...(action === "move" ? { collectionId: bulkBinder || null } : {}),
        ...(action === "condition" ? { condition: bulkCondition } : {}),
        ...(action === "status" ? { status: bulkStatus } : {}),
      };
      const res = await fetch("/api/cards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        affected?: number;
        updated?: number;
        noData?: number;
        errors?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Bulk action failed");
      }
      if (action === "sync") {
        setBulkMessage(
          `Synced: ${data.updated ?? 0} updated, ${data.noData ?? 0} no data, ${data.errors ?? 0} errors.`
        );
      } else {
        setBulkMessage(`Updated ${data.affected ?? selectedIds.size} card(s).`);
      }
      setSelectedIds(new Set());
      await refreshCards();
    } catch (err) {
      setBulkMessage(err instanceof Error ? err.message : "Bulk action failed");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleDeleteSale(saleId: string) {
    const res = await fetch(`/api/sales/${encodeURIComponent(saleId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshSales();
      router.refresh();
    }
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

  function buildCardsQueryUrl(limitOverride?: number, offsetOverride?: number) {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (conditionFilter !== "all") params.set("condition", conditionFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (collectionFilter !== "all") params.set("collectionId", collectionFilter);
    if (sortBy !== "recent") params.set("sort", sortBy);
    const lim = limitOverride ?? pageSize;
    const off = offsetOverride ?? (lim === 0 ? 0 : (safePage - 1) * lim);
    params.set("limit", String(lim));
    params.set("offset", String(off));
    return `/api/cards?${params.toString()}`;
  }

  useEffect(() => {
    if (!serverPaginated) return;
    if (firstFetchRef.current) {
      firstFetchRef.current = false;
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(buildCardsQueryUrl());
        if (!res.ok || !active) return;
        const data = (await res.json()) as { cards: CardRow[]; total?: number };
        if (!active) return;
        setCards(data.cards);
        if (typeof data.total === "number") setServerTotal(data.total);
      } catch {
        // Ignore transient query errors
      }
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverPaginated, search, categoryFilter, conditionFilter, statusFilter, collectionFilter, sortBy, safePage, pageSize]);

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

  async function handleDelete(id: string) {
    const res = await fetch(`/api/cards/${id}`, { method: "DELETE" });
    if (res.ok) {
      setCards((prev) => prev.filter((c) => c.id !== id));
      router.refresh();
    }
  }

  async function handleExportCsv(customColumns?: CsvExportColumn[]) {
    let exportRows = filteredCards;
    if (serverPaginated && serverTotal > cards.length) {
      const res = await fetch(buildCardsQueryUrl(0, 0));
      if (res.ok) {
        const data = (await res.json()) as { cards: CardRow[] };
        exportRows = data.cards;
      }
    }
    const csv = cardsToCsv(exportRows, collectionNamesById, customColumns);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `waxly-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell
      actions={
        <>
          <button
            type="button"
            onClick={() => setShowCsvExportModal(true)}
            disabled={filteredCards.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/90 bg-zinc-950/85 px-3.5 py-2 text-sm font-medium text-zinc-100 shadow-lg backdrop-blur-md transition hover:border-zinc-500 hover:bg-zinc-900 disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-zinc-300" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/90 bg-zinc-950/85 px-3.5 py-2 text-sm font-medium text-zinc-100 shadow-lg backdrop-blur-md transition hover:border-zinc-500 hover:bg-zinc-900"
          >
            <Upload className="h-4 w-4 text-zinc-300" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => setShowScannerModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-zinc-950/85 px-3.5 py-2 text-sm font-medium text-amber-300 shadow-lg backdrop-blur-md transition hover:border-amber-400 hover:bg-zinc-900"
          >
            <Camera className="h-4 w-4" />
            Scan Card
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingCard(null);
              setScannedDraft(null);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 shadow-lg shadow-amber-500/10 transition hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" />
            Add Card
          </button>
        </>
      }
    >
      <section className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-900/40 shadow-xl">
        <CollectionToolbar
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
          search={search}
          onSearchChange={setSearch}
          collectionFilter={collectionFilter}
          onCollectionFilterChange={setCollectionFilter}
          collections={collections}
          conditionFilter={conditionFilter}
          onConditionFilterChange={setConditionFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          sortBy={sortBy}
          onSortByChange={setSortBy}
          valuationMode={valuationMode}
          onValuationModeChange={setValuationMode}
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            setViewMode(mode);
            if (mode === "sales") void refreshSales();
          }}
        />

        {viewMode === "inventory" && (
          <BulkActionsBar
            selectedCount={selectedIds.size}
            collections={collections}
            bulkBinder={bulkBinder}
            onBulkBinderChange={setBulkBinder}
            bulkCondition={bulkCondition}
            onBulkConditionChange={setBulkCondition}
            bulkStatus={bulkStatus}
            onBulkStatusChange={setBulkStatus}
            bulkBusy={bulkBusy}
            onAction={(action) => void handleBulkAction(action)}
            onClear={() => setSelectedIds(new Set())}
          />
        )}

        {bulkMessage && (
          <div className="border-b border-zinc-800/80 bg-zinc-950/60 px-5 py-2 text-xs text-amber-200">
            {bulkMessage}
          </div>
        )}

        {viewMode === "sales" ? (
          <SalesLedgerPanel
            sales={sales}
            summary={salesSummary}
            loading={loadingSales}
            onDeleteSale={(saleId) => void handleDeleteSale(saleId)}
          />
        ) : filteredCards.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-zinc-400">
            No matching cards found. Click <strong className="text-zinc-200">Add Card</strong> or{" "}
            <strong className="text-zinc-200">Scan Card</strong> to add one.
          </div>
        ) : (
          <div className="overflow-x-auto">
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
              valuationMode={valuationMode}
              feeConfig={feeConfig}
              momentumByCardId={momentumByCardId}
              athByCardId={athByCardId}
              onSelectCard={setDetailCard}
              onQuantityStep={(card, delta) => void handleQuantityStep(card, delta)}
              onEditCard={(card) => {
                setEditingCard(card);
                setScannedDraft(null);
                setShowAddModal(true);
              }}
              onDeleteCard={handleDelete}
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
      </section>

      {detailCard && (
        <CardDetailDrawer
          card={detailCard}
          collectionName={
            detailCard.collectionId ? collectionNamesById[detailCard.collectionId] ?? null : null
          }
          onClose={() => setDetailCard(null)}
          onEdit={(card) => {
            setDetailCard(null);
            setEditingCard(card);
            setScannedDraft(null);
            setShowAddModal(true);
          }}
          onCardUpdated={async (updated) => {
            setDetailCard(updated);
            await refreshCards();
          }}
          onCardSold={async () => {
            await refreshCards();
            if (viewMode === "sales") {
              await refreshSales();
            }
          }}
        />
      )}

      {showAddModal && (
        <AddEditCardModal
          card={editingCard}
          initialDraft={scannedDraft}
          collections={collections}
          existingCards={cards}
          enableRemoteDuplicateCheck
          onClose={() => {
            setShowAddModal(false);
            setEditingCard(null);
            setScannedDraft(null);
          }}
          onSaved={async () => {
            setShowAddModal(false);
            setEditingCard(null);
            setScannedDraft(null);
            await refreshCards();
          }}
        />
      )}

      {showScannerModal && (
        <WebcamScannerModal
          collections={collections}
          onClose={() => setShowScannerModal(false)}
          onScanned={(draft) => {
            setShowScannerModal(false);
            setEditingCard(null);
            setScannedDraft(draft);
            setShowAddModal(true);
          }}
          onBatchCommitted={async () => {
            setShowScannerModal(false);
            await refreshCards();
          }}
        />
      )}

      {showCsvModal && (
        <CsvImportModal
          onClose={() => setShowCsvModal(false)}
          onImported={async () => {
            setShowCsvModal(false);
            await refreshCards();
          }}
        />
      )}

      {showCsvExportModal && (
        <CsvExportModal
          cardCount={filteredCards.length}
          onClose={() => setShowCsvExportModal(false)}
          onExport={handleExportCsv}
        />
      )}
    </AppShell>
  );
}
