"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FolderPlus, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import type { CardRow, CollectionRow } from "@/db/schema";
import { cardsToCsv } from "@/lib/csv";
import { calculatePortfolioSummary, formatCents } from "@/lib/portfolio";
import { CATEGORIES, CONDITIONS, type CardCategory } from "@/lib/validation";
import { AddEditCardModal } from "./AddEditCardModal";
import { CollectionModal } from "./CollectionModal";
import { CsvImportModal } from "./CsvImportModal";

interface WaxlyDashboardProps {
  initialCards: CardRow[];
  collections: CollectionRow[];
}

const CATEGORY_LABELS: Record<CardCategory, string> = {
  mtg: "MTG",
  baseball: "Baseball",
  basketball: "Basketball",
  football: "Football",
};

function formatCardSubtitle(card: CardRow): string {
  try {
    const attrs = JSON.parse(card.attributes) as Record<string, unknown>;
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
  } catch {
    return "";
  }
}

export function WaxlyDashboard({
  initialCards,
  collections: initialCollections,
}: WaxlyDashboardProps) {
  const router = useRouter();
  const [cards, setCards] = useState<CardRow[]>(initialCards);
  const [collections, setCollections] = useState<CollectionRow[]>(initialCollections);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [conditionFilter, setConditionFilter] = useState<string>("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");

  const [editingCard, setEditingCard] = useState<CardRow | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);

  const collectionNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of collections) map[c.id] = c.name;
    return map;
  }, [collections]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (categoryFilter !== "all" && c.category !== categoryFilter) return false;
      if (conditionFilter !== "all" && c.condition !== conditionFilter) return false;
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
  }, [cards, search, categoryFilter, conditionFilter, collectionFilter]);

  const summary = useMemo(
    () =>
      calculatePortfolioSummary(
        filteredCards.map((c) => ({
          category: c.category,
          quantity: c.quantity,
          costBasisCents: c.costBasisCents,
          marketValueCents: c.marketValueCents,
        }))
      ),
    [filteredCards]
  );

  async function refreshData() {
    const [cardsRes, colsRes] = await Promise.all([
      fetch("/api/cards"),
      fetch("/api/collections"),
    ]);
    if (cardsRes.ok) {
      const data = (await cardsRes.json()) as { cards: CardRow[] };
      setCards(data.cards);
    }
    if (colsRes.ok) {
      const data = (await colsRes.json()) as { collections: CollectionRow[] };
      setCollections(data.collections);
    }
    router.refresh();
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

  const gainPositive = summary.unrealizedGainLossCents >= 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Waxly</h1>
          <p className="mt-1 text-sm text-slate-400">
            Local-first trading card &amp; portfolio organizer
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCollectionModal(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            <FolderPlus className="h-4 w-4" />
            New Binder
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredCards.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingCard(null);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            Add Card
          </button>
        </div>
      </header>

      <section
        aria-label="Portfolio summary"
        className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Market Value</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatCents(summary.totalMarketValueCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Cost Basis</p>
          <p className="mt-2 text-2xl font-semibold text-slate-200">
            {formatCents(summary.totalCostBasisCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Unrealized Gain / Loss
          </p>
          <p
            className={`mt-2 text-2xl font-semibold ${
              gainPositive ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {gainPositive ? "+" : ""}
            {formatCents(summary.unrealizedGainLossCents)}
            {summary.roiPercent !== null ? ` (${summary.roiPercent}%)` : ""}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Total Cards</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {summary.totalQuantity}{" "}
            <span className="text-sm font-normal text-slate-400">
              ({summary.uniqueCards} unique)
            </span>
          </p>
        </div>
      </section>

      <section
        aria-label="Category breakdown"
        className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {CATEGORIES.map((cat) => {
          const b = summary.byCategory[cat];
          const catPositive = b.gainLossCents >= 0;
          return (
            <div
              key={cat}
              className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/30 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-slate-200">{CATEGORY_LABELS[cat]}</p>
                <p className="text-xs text-slate-400">{b.totalQuantity} cards</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-white">{formatCents(b.marketValueCents)}</p>
                <p className={`text-xs ${catPositive ? "text-emerald-400" : "text-rose-400"}`}>
                  {catPositive ? "+" : ""}
                  {formatCents(b.gainLossCents)}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/40">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                categoryFilter === "all"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              All
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  categoryFilter === cat
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search card, set, player..."
                aria-label="Search collection"
                className="rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <select
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value)}
              aria-label="Filter by binder"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-200"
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
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-200"
            >
              <option value="all">All Conditions</option>
              {CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-400">
            No matching cards found. Click <strong>Add Card</strong> or{" "}
            <strong>Import CSV</strong> to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-5 py-3">Card</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Set</th>
                  <th className="px-5 py-3">Cond.</th>
                  <th className="px-5 py-3 text-right">Qty</th>
                  <th className="px-5 py-3 text-right">Cost</th>
                  <th className="px-5 py-3 text-right">Market</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredCards.map((card) => {
                  const subtitle = formatCardSubtitle(card);
                  const colName = card.collectionId ? collectionNamesById[card.collectionId] : null;
                  return (
                    <tr key={card.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3">
                        <div className="font-medium text-white">{card.name}</div>
                        {(subtitle || colName) && (
                          <div className="text-xs text-slate-400">
                            {[subtitle, colName].filter(Boolean).join(" • ")}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-300">
                        {CATEGORY_LABELS[card.category]}
                      </td>
                      <td className="px-5 py-3 text-slate-400">
                        {card.setName} {card.year ? `(${card.year})` : ""}
                      </td>
                      <td className="px-5 py-3 text-slate-300">{card.condition}</td>
                      <td className="px-5 py-3 text-right text-slate-300">{card.quantity}</td>
                      <td className="px-5 py-3 text-right text-slate-400">
                        {formatCents(card.costBasisCents)}
                      </td>
                      <td className="px-5 py-3 text-right font-medium text-white">
                        {formatCents(card.marketValueCents)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCard(card);
                              setShowAddModal(true);
                            }}
                            aria-label={`Edit ${card.name}`}
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(card.id)}
                            aria-label={`Delete ${card.name}`}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-400"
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
          </div>
        )}
      </section>

      {showAddModal && (
        <AddEditCardModal
          card={editingCard}
          collections={collections}
          onClose={() => {
            setShowAddModal(false);
            setEditingCard(null);
          }}
          onSaved={async () => {
            setShowAddModal(false);
            setEditingCard(null);
            await refreshData();
          }}
        />
      )}

      {showCsvModal && (
        <CsvImportModal
          onClose={() => setShowCsvModal(false)}
          onImported={async () => {
            setShowCsvModal(false);
            await refreshData();
          }}
        />
      )}

      {showCollectionModal && (
        <CollectionModal
          onClose={() => setShowCollectionModal(false)}
          onCreated={async () => {
            setShowCollectionModal(false);
            await refreshData();
          }}
        />
      )}
    </main>
  );
}
