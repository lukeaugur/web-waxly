"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type { CardRow, CollectionRow, SaleRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { cardsToCsv, type CsvExportColumn } from "@/lib/csv";
import type { CardMomentum } from "@/lib/hygiene";
import type { CardAthInfo } from "@/lib/tickerAndAth";
import {
  calculateNetProceedsCents,
  DEFAULT_LIQUIDATION_CONFIG,
  evaluateCardRisk,
  type LiquidationFeeConfig,
} from "@/lib/intelligence";
import { formatCents, type SalesSummary } from "@/lib/portfolio";
import type { ScannedCardDraft } from "@/lib/scanner";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import {
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  parseCardAttributes,
  type CardCondition,
  type CardStatus,
} from "@/lib/validation";
import { AddEditCardModal } from "./AddEditCardModal";
import { AppShell } from "./AppShell";
import { BulkActionsBar } from "./BulkActionsBar";
import { CardDetailDrawer } from "./CardDetailDrawer";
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

const CONDITION_BADGE_STYLES: Record<string, string> = {
  GRADED: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  NM: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  LP: "border-zinc-700 bg-zinc-800/80 text-zinc-300",
  MP: "border-zinc-700 bg-zinc-800/60 text-zinc-400",
  HP: "border-orange-500/30 bg-orange-500/10 text-orange-300",
  DMG: "border-rose-500/30 bg-rose-500/10 text-rose-300",
};

function formatCardSubtitle(card: CardRow): string {
  const attrs = parseCardAttributes(card.attributes);
  const parts: string[] = [];
  if (typeof attrs.parallel === "string" && attrs.parallel) parts.push(attrs.parallel);
  if (attrs.isRookie) parts.push("RC");
  if (typeof attrs.gradeCompany === "string" && attrs.gradeCompany) {
    parts.push(`${attrs.gradeCompany} ${attrs.gradeValue ?? ""}`.trim());
  }
  if (typeof attrs.finish === "string" && attrs.finish !== "nonfoil") {
    parts.push(attrs.finish);
  }
  return parts.join(" • ");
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
      if (statusFilter === "all" && c.status === "sold") return false;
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-zinc-900/70 px-5 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                categoryFilter === "all"
                  ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              }`}
            >
              All
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  categoryFilter === cat
                    ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                    : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search card, set, player..."
                aria-label="Search collection"
                className="rounded-lg border border-zinc-700/80 bg-zinc-950 py-1.5 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
              />
            </div>

            <select
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value)}
              aria-label="Filter by binder"
              className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
            >
              <option value="all">All Binders</option>
              <option value="unassigned">Unassigned</option>
              {collections.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>

            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              aria-label="Filter by condition"
              className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
            >
              <option value="all">All Conditions</option>
              {CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              {CARD_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {CARD_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort cards"
              className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none"
            >
              <option value="recent">Recently Updated</option>
              <option value="value">Market Value (High → Low)</option>
              <option value="gain">Gain / Loss (High → Low)</option>
              <option value="name">Name (A → Z)</option>
            </select>

            <div
              role="group"
              aria-label="Collection valuation mode"
              className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
            >
              <button
                type="button"
                onClick={() => setValuationMode("gross")}
                aria-pressed={valuationMode === "gross"}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  valuationMode === "gross"
                    ? "bg-amber-400 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Gross
              </button>
              <button
                type="button"
                onClick={() => setValuationMode("net")}
                aria-pressed={valuationMode === "net"}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  valuationMode === "net"
                    ? "bg-amber-400 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Net Walk-Away
              </button>
            </div>

            <div
              role="group"
              aria-label="Collection view mode"
              className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode("inventory")}
                aria-pressed={viewMode === "inventory"}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === "inventory"
                    ? "bg-amber-400 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Inventory
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("sales");
                  void refreshSales();
                }}
                aria-pressed={viewMode === "sales"}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === "sales"
                    ? "bg-amber-400 text-zinc-950"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Sales Ledger
              </button>
            </div>
          </div>
        </div>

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
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800/80 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="w-10 px-4 py-3.5">
                    <input
                      type="checkbox"
                      aria-label="Select all visible cards"
                      checked={
                        pagedCards.length > 0 &&
                        pagedCards.every((c) => selectedIds.has(c.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(new Set(pagedCards.map((c) => c.id)));
                        } else {
                          setSelectedIds(new Set());
                        }
                      }}
                      className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-amber-400"
                    />
                  </th>
                  <th className="px-5 py-3.5">Card</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Set</th>
                  <th className="px-5 py-3.5">Cond.</th>
                  <th className="px-5 py-3.5 text-right">Qty</th>
                  <th className="px-5 py-3.5 text-right">Cost</th>
                  <th className="px-5 py-3.5 text-right">Market</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {pagedCards.map((card) => {
                  const subtitle = formatCardSubtitle(card);
                  const colName = card.collectionId ? collectionNamesById[card.collectionId] : null;
                  const condStyle =
                    CONDITION_BADGE_STYLES[card.condition] ??
                    "border-zinc-700 bg-zinc-800 text-zinc-300";

                  const syncInfo = getPriceSyncDisplay(
                    card.lastPriceSyncAt,
                    card.lastPriceSyncStatus
                  );
                  const syncToneClass =
                    syncInfo.tone === "emerald"
                      ? "text-emerald-400"
                      : syncInfo.tone === "amber"
                        ? "text-amber-300"
                        : syncInfo.tone === "rose"
                          ? "text-rose-400"
                          : "text-zinc-500";

                  const risk = evaluateCardRisk({
                    category: card.category,
                    year: card.year,
                    condition: card.condition,
                    marketValueCents: card.marketValueCents,
                  });
                  const attrs = parseCardAttributes(card.attributes);
                  const liquidityTier =
                    typeof attrs.liquidityTier === "string" ? attrs.liquidityTier : null;
                  const displayMarketCents =
                    valuationMode === "net"
                      ? calculateNetProceedsCents(
                          card.marketValueCents,
                          card.quantity,
                          feeConfig
                        )
                      : card.marketValueCents * card.quantity;

                  return (
                    <tr key={card.id} className="transition hover:bg-zinc-800/35">
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${card.name}`}
                          checked={selectedIds.has(card.id)}
                          onChange={(e) => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(card.id);
                              else next.delete(card.id);
                              return next;
                            });
                          }}
                          className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-amber-400"
                        />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailCard(card)}
                            className="text-left font-medium text-white transition hover:text-amber-300 hover:underline"
                          >
                            {card.name}
                          </button>
                          {card.status && card.status !== "vaulted" && (
                            <span className="rounded-md border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                              {CARD_STATUS_LABELS[card.status]}
                            </span>
                          )}
                          {risk && risk.level !== "muted" && (
                            <span
                              title={risk.detail}
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                                risk.level === "amber"
                                  ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              }`}
                            >
                              {risk.label}
                            </span>
                          )}
                          {liquidityTier && (
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                                liquidityTier === "liquid"
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                  : liquidityTier === "moderate"
                                    ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                                    : "border-zinc-700 bg-zinc-800/80 text-zinc-400"
                              }`}
                            >
                              {liquidityTier}
                            </span>
                          )}
                        </div>
                        {(subtitle || colName) && (
                          <div className="mt-0.5 text-xs text-zinc-400">
                            {[subtitle, colName].filter(Boolean).join(" • ")}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-md border border-zinc-700/80 bg-zinc-800/60 px-2 py-0.5 text-xs font-medium text-zinc-300">
                          {CATEGORY_LABELS[card.category]}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-400">
                        {card.setName} {card.year ? `(${card.year})` : ""}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-xs font-medium ${condStyle}`}
                        >
                          {card.condition}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-zinc-300">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/70 px-1 py-0.5">
                          <button
                            type="button"
                            disabled={card.quantity <= 1}
                            onClick={() => void handleQuantityStep(card, -1)}
                            aria-label={`Decrease quantity for ${card.name}`}
                            className="rounded px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                          >
                            −
                          </button>
                          <span className="min-w-[1.5rem] text-center font-medium text-zinc-200">
                            {card.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleQuantityStep(card, 1)}
                            aria-label={`Increase quantity for ${card.name}`}
                            className="rounded px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-zinc-400">
                        <div>{formatCents(card.costBasisCents * card.quantity)}</div>
                        {card.quantity > 1 && (
                          <div className="text-[11px] text-zinc-500">
                            {formatCents(card.costBasisCents)} ea
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-white">
                          {formatCents(displayMarketCents)}
                        </div>
                        {valuationMode === "net" ? (
                          <div className="text-[11px] text-amber-300/80">
                            Net ({formatCents(card.marketValueCents * card.quantity)} gross)
                          </div>
                        ) : (
                          card.quantity > 1 && (
                            <div className="text-[11px] text-zinc-400">
                              {formatCents(card.marketValueCents)} ea
                            </div>
                          )
                        )}
                        {momentumByCardId[card.id] &&
                          momentumByCardId[card.id].direction !== "flat" && (
                            <div
                              className={`mt-0.5 text-[11px] font-medium ${
                                momentumByCardId[card.id].direction === "rising"
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }`}
                            >
                              {momentumByCardId[card.id].direction === "rising"
                                ? `↗ +${momentumByCardId[card.id].deltaPercent}%`
                                : `↘ ${momentumByCardId[card.id].deltaPercent}%`}
                            </div>
                          )}
                        {athByCardId[card.id] && (
                          <div
                            className={`mt-0.5 text-[10px] font-medium ${
                              athByCardId[card.id].atAth
                                ? "text-emerald-400"
                                : "text-zinc-500"
                            }`}
                          >
                            {athByCardId[card.id].atAth
                              ? "At ATH!"
                              : `${athByCardId[card.id].offPeakPercent}% from peak`}
                          </div>
                        )}
                        <div
                          title={syncInfo.detailText}
                          className={`mt-0.5 text-[11px] font-medium ${syncToneClass}`}
                        >
                          {syncInfo.shortLabel}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={getEbaySoldUrl(buildCardCompQuery(card))}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Check eBay Sold Comps"
                            aria-label={`Check sold comps for ${card.name}`}
                            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCard(card);
                              setScannedDraft(null);
                              setShowAddModal(true);
                            }}
                            aria-label={`Edit ${card.name}`}
                            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(card.id)}
                            aria-label={`Delete ${card.name}`}
                            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {totalCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 px-5 py-3 text-xs text-zinc-400">
                <span className="tabular-nums">
                  Showing{" "}
                  {pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1}–
                  {pageSize === 0
                    ? totalCount
                    : Math.min(safePage * pageSize, totalCount)}{" "}
                  of {totalCount} cards
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={String(pageSize)}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    aria-label="Rows per page"
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
                  >
                    <option value="25">25 / page</option>
                    <option value="50">50 / page</option>
                    <option value="100">100 / page</option>
                    <option value="0">All</option>
                  </select>
                  {totalPages > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-amber-400/50 disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <span className="tabular-nums text-zinc-300">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-amber-400/50 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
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
