"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FolderPlus, LayoutGrid, List, Pencil, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CardRow, CollectionRow } from "@/db/schema";
import type { BinderCollectionStats } from "@/lib/bindersQuery";
import { formatCents } from "@/lib/portfolio";
import { isOwnedCardStatus, type CollectionType } from "@/lib/cardConstants";
import { AppShell } from "./AppShell";
import { CollectionModal } from "./CollectionModal";

interface BindersCardInput {
  collectionId?: string | null;
  status?: string;
  quantity: number;
  marketValueCents: number;
  costBasisCents: number;
}

interface BindersViewProps {
  initialCollections: CollectionRow[];
  cards?: Array<Partial<CardRow> & BindersCardInput>;
  initialStatsByCollection?: Record<string, BinderCollectionStats>;
}

type TypeFilter = "all" | CollectionType;
type SortOption = "value" | "qty" | "gain" | "name";
type ViewMode = "table" | "cards";

const TYPE_FILTER_OPTIONS: ReadonlyArray<{ id: TypeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "binder", label: "Binders" },
  { id: "box", label: "Boxes" },
  { id: "vault", label: "Vaults" },
];

export function BindersView({
  initialCollections,
  cards = [],
  initialStatsByCollection,
}: BindersViewProps) {
  const router = useRouter();
  const [collections, setCollections] = useState<CollectionRow[]>(initialCollections);
  const [showModal, setShowModal] = useState(false);
  const [editingCollection, setEditingCollection] = useState<CollectionRow | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("value");
  const [viewMode, setViewMode] = useState<ViewMode>("table");

  const statsByCollection = useMemo(() => {
    if (initialStatsByCollection) return initialStatsByCollection;
    const map: Record<string, BinderCollectionStats> = {};
    for (const c of cards) {
      if (c.status && !isOwnedCardStatus(c.status)) continue;
      const key = c.collectionId ?? "unassigned";
      if (!map[key]) {
        map[key] = { qty: 0, marketCents: 0, costCents: 0, trackedMarketCents: 0, trackedCostCents: 0 };
      }
      map[key].qty += c.quantity;
      map[key].marketCents += c.marketValueCents * c.quantity;
      map[key].costCents += c.costBasisCents * c.quantity;
      if (c.costBasisSource !== "unknown" || c.costBasisCents > 0) {
        map[key].trackedMarketCents = (map[key].trackedMarketCents ?? 0) + c.marketValueCents * c.quantity;
        map[key].trackedCostCents = (map[key].trackedCostCents ?? 0) + c.costBasisCents * c.quantity;
      }
    }
    return map;
  }, [cards, initialStatsByCollection]);

  async function refreshCollections() {
    const res = await fetch("/api/collections");
    if (res.ok) {
      const data = (await res.json()) as { collections: CollectionRow[] };
      setCollections(data.collections);
    }
    router.refresh();
  }

  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDelete(id: string) {
    setDeleteError(null);
    try {
      const res = await fetch(`/api/collections/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setDeleteError(data.error || "Failed to delete binder/box.");
        return;
      }
      setCollections((prev) => prev.filter((c) => c.id !== id));
      router.refresh();
    } catch {
      setDeleteError("Network error while deleting binder/box.");
    }
  }

  const unassigned = statsByCollection.unassigned ?? { qty: 0, marketCents: 0, costCents: 0 };

  const totals = useMemo(() => {
    let storedQty = 0;
    let storedMarketCents = 0;
    let storedTrackedMarketCents = 0;
    let storedTrackedCostCents = 0;
    for (const col of collections) {
      const stats = statsByCollection[col.id];
      if (!stats) continue;
      storedQty += stats.qty;
      storedMarketCents += stats.marketCents;
      storedTrackedMarketCents += stats.trackedMarketCents ?? stats.marketCents;
      storedTrackedCostCents += stats.trackedCostCents ?? stats.costCents;
    }
    return {
      storedQty,
      storedMarketCents,
      storedGainCents: storedTrackedMarketCents - storedTrackedCostCents,
    };
  }, [collections, statsByCollection]);

  const filteredCollections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = collections.filter((col) => {
      if (typeFilter !== "all" && col.type !== typeFilter) return false;
      if (q && !`${col.name} ${col.description}`.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      const sa = statsByCollection[a.id] ?? { qty: 0, marketCents: 0, costCents: 0 };
      const sb = statsByCollection[b.id] ?? { qty: 0, marketCents: 0, costCents: 0 };
      if (sortBy === "qty") return sb.qty - sa.qty || a.name.localeCompare(b.name);
      if (sortBy === "gain") {
        const gainA = (sa.trackedMarketCents ?? sa.marketCents) - (sa.trackedCostCents ?? sa.costCents);
        const gainB = (sb.trackedMarketCents ?? sb.marketCents) - (sb.trackedCostCents ?? sb.costCents);
        return gainB - gainA || a.name.localeCompare(b.name);
      }
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return sb.marketCents - sa.marketCents || a.name.localeCompare(b.name);
    });
  }, [collections, search, sortBy, statsByCollection, typeFilter]);

  return (
    <AppShell
      title="Binders & Boxes"
      subtitle="Organize binders, storage boxes, and graded vaults"
      needsSetup={false}
    >
      {deleteError && (
        <p role="alert" className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {deleteError}
        </p>
      )}
      <section
        aria-label="Storage summary"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <Card className="h-full py-5">
          <CardContent className="px-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Locations
            </p>
            <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
              {collections.length}
            </p>
          </CardContent>
        </Card>

        <Card className="h-full py-5">
          <CardContent className="px-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Stored Cards
            </p>
            <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
              {totals.storedQty.toLocaleString()}
            </p>
          </CardContent>
        </Card>

        <Card className="h-full py-5">
          <CardContent className="px-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Stored Market Value
            </p>
            <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
              {formatCents(totals.storedMarketCents)}
            </p>
            <p
              className={`mt-1 text-xs font-medium tabular-nums ${
                totals.storedGainCents >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {totals.storedGainCents >= 0 ? "+" : ""}
              {formatCents(totals.storedGainCents)} unrealized
            </p>
          </CardContent>
        </Card>

        <Card className="h-full border-dashed bg-card/60 py-5">
          <CardContent className="px-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Loose / Unassigned
              </p>
              <Link
                href="/collection?binder=unassigned"
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
              >
                View <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
              {unassigned.qty.toLocaleString()} cards
            </p>
            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
              {formatCents(unassigned.marketCents)}
            </p>
          </CardContent>
        </Card>
      </section>

      <Card className="overflow-hidden py-0 gap-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute inset-y-0 start-2.5 my-auto h-3.5 w-3.5 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter binders & boxes..."
                aria-label="Filter binders and boxes"
                className="h-8 ps-8 text-xs"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by location type"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background p-0.5"
            >
              {TYPE_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={typeFilter === opt.id}
                  onClick={() => setTypeFilter(opt.id)}
                  className={`h-6.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    typeFilter === opt.id
                      ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              size="sm"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort locations"
              className="w-auto"
            >
              <option value="value">Market Value (High → Low)</option>
              <option value="qty">Card Count (High → Low)</option>
              <option value="gain">Gain / Loss (High → Low)</option>
              <option value="name">Name (A → Z)</option>
            </Select>

            <div
              role="group"
              aria-label="Storage view mode"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background p-0.5"
            >
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={`inline-flex h-6.5 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
                  viewMode === "table"
                    ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Table
              </button>
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className={`inline-flex h-6.5 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
                  viewMode === "cards"
                    ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingCollection(null);
                setShowModal(true);
              }}
              className="h-8 gap-1.5 font-semibold"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              New Binder / Box
            </Button>
          </div>
        </div>

        {filteredCollections.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-muted-foreground">
            {collections.length === 0
              ? "No binders or boxes yet. Click New Binder / Box to create one."
              : "No binders or boxes match your current filter."}
          </div>
        ) : viewMode === "table" ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Location</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-end">Cards</TableHead>
                <TableHead className="text-end">Cost Basis</TableHead>
                <TableHead className="text-end">Market Value</TableHead>
                <TableHead className="text-end">Unrealized P&amp;L</TableHead>
                <TableHead className="text-end">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCollections.map((col) => {
                const stats = statsByCollection[col.id] ?? {
                  qty: 0,
                  marketCents: 0,
                  costCents: 0,
                };
                const gain =
                  (stats.trackedMarketCents ?? stats.marketCents) -
                  (stats.trackedCostCents ?? stats.costCents);
                return (
                  <TableRow key={col.id}>
                    <TableCell className="whitespace-normal">
                      <Link
                        href={`/collection?binder=${col.id}`}
                        className="font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                      >
                        {col.name}
                      </Link>
                      {col.description && (
                        <p className="text-xs leading-tight text-muted-foreground">
                          {col.description}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className="border-amber-500/30 bg-amber-500/10 text-[11px] uppercase text-amber-700 dark:text-amber-300"
                      >
                        {col.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {stats.qty.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-end tabular-nums text-muted-foreground">
                      {formatCents(stats.costCents)}
                    </TableCell>
                    <TableCell className="text-end font-semibold tabular-nums">
                      {formatCents(stats.marketCents)}
                    </TableCell>
                    <TableCell
                      className={`text-end font-medium tabular-nums ${
                        gain >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {gain >= 0 ? "+" : ""}
                      {formatCents(gain)}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Link
                          href={`/collection?binder=${col.id}`}
                          className="inline-flex items-center gap-1 whitespace-nowrap pe-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
                        >
                          View Cards <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setEditingCollection(col);
                            setShowModal(true);
                          }}
                          aria-label={`Edit ${col.name}`}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(col.id)}
                          aria-label={`Delete ${col.name}`}
                          className="h-7 w-7 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="grid gap-4 p-5 @md/main:grid-cols-2 @4xl/main:grid-cols-3">
            {filteredCollections.map((col) => {
              const stats = statsByCollection[col.id] ?? { qty: 0, marketCents: 0, costCents: 0 };
              const gain =
                (stats.trackedMarketCents ?? stats.marketCents) -
                (stats.trackedCostCents ?? stats.costCents);
              return (
                <Card key={col.id} className="flex flex-col justify-between rounded-lg py-4">
                  <CardContent className="flex h-full flex-col justify-between px-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Badge
                            variant="outline"
                            className="border-amber-500/30 bg-amber-500/10 text-[11px] uppercase text-amber-700 dark:text-amber-300"
                          >
                            {col.type}
                          </Badge>
                          <h2 className="mt-1.5 text-base font-semibold text-foreground">
                            {col.name}
                          </h2>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingCollection(col);
                              setShowModal(true);
                            }}
                            aria-label={`Edit ${col.name}`}
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(col.id)}
                            aria-label={`Delete ${col.name}`}
                            className="h-7 w-7 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      {col.description && (
                        <p className="mt-1 text-xs text-muted-foreground">{col.description}</p>
                      )}
                    </div>

                    <div className="mt-4 border-t border-border pt-3">
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="text-muted-foreground">{stats.qty} cards</span>
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatCents(stats.marketCents)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span
                          className={
                            gain >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }
                        >
                          {gain >= 0 ? "+" : ""}
                          {formatCents(gain)}
                        </span>
                        <Link
                          href={`/collection?binder=${col.id}`}
                          className="inline-flex items-center gap-1 font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
                        >
                          View Cards <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </Card>

      {showModal && (
        <CollectionModal
          collection={editingCollection}
          onClose={() => {
            setShowModal(false);
            setEditingCollection(null);
          }}
          onCreated={async () => {
            setShowModal(false);
            setEditingCollection(null);
            await refreshCollections();
          }}
        />
      )}
    </AppShell>
  );
}
