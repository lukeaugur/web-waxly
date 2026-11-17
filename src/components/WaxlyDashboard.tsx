"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Download,
  ExternalLink,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
} from "lucide-react";
import type { CardRow, CollectionRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { cardsToCsv } from "@/lib/csv";
import { calculatePortfolioSummary, formatCents } from "@/lib/portfolio";
import type { ScannedCardDraft } from "@/lib/scanner";
import {
  CATEGORIES,
  CONDITIONS,
  parseCardAttributes,
  type CardCategory,
} from "@/lib/validation";
import { AddEditCardModal } from "./AddEditCardModal";
import { CollectionModal } from "./CollectionModal";
import { CsvImportModal } from "./CsvImportModal";
import { WebcamScannerModal } from "./WebcamScannerModal";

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
  const [scannedDraft, setScannedDraft] = useState<ScannedCardDraft | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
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
    <main className="mx-auto max-w-6xl px-5 py-6 sm:px-6">
      {/* Hero Header with Generated Artwork */}
      <header className="relative mb-6 overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#09090b] shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/waxly-banner.jpg"
          alt="Waxly holographic lizard trading cards banner"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_45%] opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090b]/85 via-[#09090b]/40 to-[#09090b]/70" />

        <div className="relative flex flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-7 sm:py-5">
          <div className="max-w-lg drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
            <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-zinc-950/80 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 backdrop-blur-sm">
              <Sparkles className="h-3 w-3" />
              Collector Vault • Local-First
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Waxly</h1>
            <p className="mt-0.5 text-xs text-zinc-200 sm:text-sm">
              MTG, Baseball, Basketball &amp; Football collection &amp; valuation
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCollectionModal(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/90 bg-zinc-950/85 px-3.5 py-2 text-sm font-medium text-zinc-100 shadow-lg backdrop-blur-md transition hover:border-zinc-500 hover:bg-zinc-900"
            >
              <FolderPlus className="h-4 w-4 text-amber-400" />
              New Binder
            </button>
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
          </div>
        </div>
      </header>

      {/* Portfolio KPI Cards */}
      <section
        aria-label="Portfolio summary"
        className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">Market Value</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-white">
            {formatCents(summary.totalMarketValueCents)}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">Cost Basis</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-200">
            {formatCents(summary.totalCostBasisCents)}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-zinc-400">
            Unrealized Gain / Loss
            {gainPositive ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
            )}
          </p>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              gainPositive ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {gainPositive ? "+" : ""}
            {formatCents(summary.unrealizedGainLossCents)}
            {summary.roiPercent !== null ? (
              <span className="ml-1.5 text-sm font-medium opacity-80">
                ({summary.roiPercent}%)
              </span>
            ) : (
              ""
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 backdrop-blur">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-zinc-400">
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            Total Cards
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-white">
            {summary.totalQuantity}{" "}
            <span className="text-sm font-normal text-zinc-400">
              ({summary.uniqueCards} unique)
            </span>
          </p>
        </div>
      </section>

      {/* Category Breakdown */}
      <section
        aria-label="Category breakdown"
        className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {CATEGORIES.map((cat) => {
          const b = summary.byCategory[cat];
          const catPositive = b.gainLossCents >= 0;
          const share =
            summary.totalMarketValueCents > 0
              ? Math.round((b.marketValueCents / summary.totalMarketValueCents) * 100)
              : 0;
          return (
            <div
              key={cat}
              className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3.5 text-sm transition hover:border-zinc-700"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-zinc-200">{CATEGORY_LABELS[cat]}</p>
                  <p className="text-xs text-zinc-500">{b.totalQuantity} cards</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-semibold text-white">{formatCents(b.marketValueCents)}</p>
                  <p className={`text-xs ${catPositive ? "text-emerald-400" : "text-rose-400"}`}>
                    {catPositive ? "+" : ""}
                    {formatCents(b.gainLossCents)}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-amber-400/80 transition-all"
                  style={{ width: `${share}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>

      {/* Collection Table & Filters */}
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
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-zinc-400">
            No matching cards found. Click <strong className="text-zinc-200">Add Card</strong> or{" "}
            <strong className="text-zinc-200">Import CSV</strong> to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800/80 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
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
                {filteredCards.map((card) => {
                  const subtitle = formatCardSubtitle(card);
                  const colName = card.collectionId ? collectionNamesById[card.collectionId] : null;
                  const condStyle =
                    CONDITION_BADGE_STYLES[card.condition] ??
                    "border-zinc-700 bg-zinc-800 text-zinc-300";

                  return (
                    <tr key={card.id} className="transition hover:bg-zinc-800/35">
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-white">{card.name}</div>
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
                        {card.quantity}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-zinc-400">
                        {formatCents(card.costBasisCents)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-white">
                        {formatCents(card.marketValueCents)}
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
          </div>
        )}
      </section>

      {showAddModal && (
        <AddEditCardModal
          card={editingCard}
          initialDraft={scannedDraft}
          collections={collections}
          onClose={() => {
            setShowAddModal(false);
            setEditingCard(null);
            setScannedDraft(null);
          }}
          onSaved={async () => {
            setShowAddModal(false);
            setEditingCard(null);
            setScannedDraft(null);
            await refreshData();
          }}
        />
      )}

      {showScannerModal && (
        <WebcamScannerModal
          onClose={() => setShowScannerModal(false)}
          onScanned={(draft) => {
            setShowScannerModal(false);
            setEditingCard(null);
            setScannedDraft(draft);
            setShowAddModal(true);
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
