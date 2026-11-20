"use client";

import { useMemo, useState } from "react";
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
import { cardsToCsv } from "@/lib/csv";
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
import { CardDetailDrawer } from "./CardDetailDrawer";
import { CsvImportModal } from "./CsvImportModal";
import { WebcamScannerModal } from "./WebcamScannerModal";

interface CollectionViewProps {
  initialCards: CardRow[];
  collections: CollectionRow[];
  initialCategory?: string;
  initialBinder?: string;
  initialSort?: string;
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
  collections,
  initialCategory = "all",
  initialBinder = "all",
  initialSort = "recent",
}: CollectionViewProps) {
  const router = useRouter();
  const [cards, setCards] = useState<CardRow[]>(initialCards);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [conditionFilter, setConditionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [collectionFilter, setCollectionFilter] = useState(initialBinder);
  const [sortBy, setSortBy] = useState(initialSort);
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

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(filteredCards.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedCards = useMemo(() => {
    if (pageSize === 0) return filteredCards;
    const start = (safePage - 1) * pageSize;
    return filteredCards.slice(start, start + pageSize);
  }, [filteredCards, pageSize, safePage]);

  async function refreshCards() {
    const res = await fetch("/api/cards");
    if (res.ok) {
      const data = (await res.json()) as { cards: CardRow[] };
      setCards(data.cards);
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

  function handleExportCsv() {
    const csv = cardsToCsv(filteredCards, collectionNamesById);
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
            onClick={handleExportCsv}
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

        {viewMode === "inventory" && selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-amber-400/20 bg-amber-400/5 px-5 py-3 text-xs">
            <span className="font-semibold text-amber-300">{selectedIds.size} selected</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={bulkBinder}
                onChange={(e) => setBulkBinder(e.target.value)}
                aria-label="Bulk target binder"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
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
                onClick={() => void handleBulkAction("move")}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-medium text-zinc-200 hover:border-amber-400/50 disabled:opacity-50"
              >
                Move
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={bulkCondition}
                onChange={(e) => setBulkCondition(e.target.value as CardCondition)}
                aria-label="Bulk target condition"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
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
                onClick={() => void handleBulkAction("condition")}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-medium text-zinc-200 hover:border-amber-400/50 disabled:opacity-50"
              >
                Set Cond.
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value as CardStatus)}
                aria-label="Bulk target status"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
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
                onClick={() => void handleBulkAction("status")}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-medium text-zinc-200 hover:border-amber-400/50 disabled:opacity-50"
              >
                Set Status
              </button>
            </div>

            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkAction("sync")}
              className="rounded-lg border border-amber-400/40 bg-zinc-900 px-2.5 py-1 font-medium text-amber-300 hover:border-amber-400 disabled:opacity-50"
            >
              Sync Prices
            </button>

            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkAction("delete")}
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
            >
              Delete
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="ml-auto text-zinc-400 hover:text-zinc-200"
            >
              Clear
            </button>
          </div>
        )}

        {bulkMessage && (
          <div className="border-b border-zinc-800/80 bg-zinc-950/60 px-5 py-2 text-xs text-amber-200">
            {bulkMessage}
          </div>
        )}

        {viewMode === "sales" ? (
          <div className="p-5">
            {salesSummary && (
              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
                  <p className="text-xs text-zinc-400">Total Proceeds ({salesSummary.totalQuantitySold} sold)</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-white">
                    {formatCents(salesSummary.totalProceedsCents)}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
                  <p className="text-xs text-zinc-400">Sold Cost Basis</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-zinc-200">
                    {formatCents(salesSummary.totalCostBasisCents)}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
                  <p className="text-xs text-zinc-400">Realized Gain / Loss</p>
                  <p
                    className={`mt-1 text-lg font-bold tabular-nums ${
                      salesSummary.realizedGainLossCents >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {salesSummary.realizedGainLossCents >= 0 ? "+" : ""}
                    {formatCents(salesSummary.realizedGainLossCents)}
                  </p>
                </div>
              </div>
            )}

            {loadingSales ? (
              <p className="py-10 text-center text-sm text-zinc-500">Loading sales ledger...</p>
            ) : sales.length === 0 ? (
              <p className="py-10 text-center text-sm text-zinc-500">
                No sales logged yet. Open any card and click <strong>Log Sale</strong> to record a sale.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800/80 text-xs uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-4 py-3">Card</th>
                      <th className="px-4 py-3">Platform</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Proceeds</th>
                      <th className="px-4 py-3 text-right">Realized P&amp;L</th>
                      <th className="px-4 py-3 text-right">Date</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {sales.map((s) => {
                      const proceeds = s.salePriceCents * s.quantity;
                      const cost = s.costBasisCents * s.quantity;
                      const pnl = proceeds - cost;
                      return (
                        <tr key={s.id} className="hover:bg-zinc-800/30">
                          <td className="px-4 py-3">
                            <p className="font-medium text-white">{s.cardName}</p>
                            {s.setName && <p className="text-xs text-zinc-500">{s.setName}</p>}
                          </td>
                          <td className="px-4 py-3 text-zinc-300">{s.platform || "—"}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-zinc-300">{s.quantity}</td>
                          <td className="px-4 py-3 text-right font-medium tabular-nums text-white">
                            {formatCents(proceeds)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium tabular-nums ${
                              pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {pnl >= 0 ? "+" : ""}
                            {formatCents(pnl)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-zinc-400">
                            {new Date(s.soldAt).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteSale(s.id)}
                              aria-label={`Delete sale for ${s.cardName}`}
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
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
                          {formatCents(card.marketValueCents * card.quantity)}
                        </div>
                        {card.quantity > 1 && (
                          <div className="text-[11px] text-zinc-400">
                            {formatCents(card.marketValueCents)} ea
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
            {filteredCards.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 px-5 py-3 text-xs text-zinc-400">
                <span className="tabular-nums">
                  Showing{" "}
                  {pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1}–
                  {pageSize === 0
                    ? filteredCards.length
                    : Math.min(safePage * pageSize, filteredCards.length)}{" "}
                  of {filteredCards.length} cards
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
    </AppShell>
  );
}
