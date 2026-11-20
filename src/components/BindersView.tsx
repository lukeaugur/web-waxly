"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, FolderPlus, Search, Trash2 } from "lucide-react";
import type { CardRow, CollectionRow } from "@/db/schema";
import { formatCents } from "@/lib/portfolio";
import type { SetCompletionReport } from "@/lib/setCompletion";
import { AppShell } from "./AppShell";
import { CollectionModal } from "./CollectionModal";

interface BindersViewProps {
  initialCollections: CollectionRow[];
  cards: CardRow[];
}

export function BindersView({ initialCollections, cards }: BindersViewProps) {
  const router = useRouter();
  const [collections, setCollections] = useState<CollectionRow[]>(initialCollections);
  const [showModal, setShowModal] = useState(false);

  const ownedMtgSets = useMemo(() => {
    const setNames = new Set<string>();
    for (const c of cards) {
      if (c.category === "mtg" && c.setName.trim()) {
        setNames.add(c.setName.trim());
      }
    }
    return Array.from(setNames).sort();
  }, [cards]);

  const [setQuery, setSetQuery] = useState(ownedMtgSets[0] ?? "");
  const [checkingSet, setCheckingSet] = useState(false);
  const [setReport, setSetReport] = useState<SetCompletionReport | null>(null);
  const [setError, setSetError] = useState<string | null>(null);

  async function handleCheckSetCompletion(e?: React.FormEvent) {
    e?.preventDefault();
    if (!setQuery.trim()) return;
    setCheckingSet(true);
    setSetError(null);
    try {
      const res = await fetch(
        `/api/catalog/set-completion?setName=${encodeURIComponent(setQuery.trim())}`
      );
      const data = (await res.json()) as {
        report?: SetCompletionReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        throw new Error(data.error || "Failed to check set completion");
      }
      setSetReport(data.report);
    } catch (err) {
      setSetReport(null);
      setSetError(err instanceof Error ? err.message : "Failed to check set completion");
    } finally {
      setCheckingSet(false);
    }
  }

  const statsByCollection = useMemo(() => {
    const map: Record<string, { qty: number; marketCents: number; costCents: number }> = {};
    for (const c of cards) {
      const key = c.collectionId ?? "unassigned";
      if (!map[key]) map[key] = { qty: 0, marketCents: 0, costCents: 0 };
      map[key].qty += c.quantity;
      map[key].marketCents += c.marketValueCents * c.quantity;
      map[key].costCents += c.costBasisCents * c.quantity;
    }
    return map;
  }, [cards]);

  async function refreshCollections() {
    const res = await fetch("/api/collections");
    if (res.ok) {
      const data = (await res.json()) as { collections: CollectionRow[] };
      setCollections(data.collections);
    }
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/collections/${id}`, { method: "DELETE" });
    if (res.ok) {
      setCollections((prev) => prev.filter((c) => c.id !== id));
      router.refresh();
    }
  }

  const unassigned = statsByCollection.unassigned ?? { qty: 0, marketCents: 0, costCents: 0 };

  return (
    <AppShell
      actions={
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 shadow-lg shadow-amber-500/10 transition hover:bg-amber-300"
        >
          <FolderPlus className="h-4 w-4" />
          New Binder
        </button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((col) => {
          const stats = statsByCollection[col.id] ?? { qty: 0, marketCents: 0, costCents: 0 };
          const gain = stats.marketCents - stats.costCents;
          return (
            <div
              key={col.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium uppercase text-amber-300">
                      {col.type}
                    </span>
                    <h2 className="mt-2 text-lg font-semibold text-white">{col.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(col.id)}
                    aria-label={`Delete ${col.name}`}
                    className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {col.description && (
                  <p className="mt-1 text-xs text-zinc-400">{col.description}</p>
                )}
              </div>

              <div className="mt-5 border-t border-zinc-800/80 pt-4">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-zinc-400">{stats.qty} cards</span>
                  <span className="font-semibold tabular-nums text-white">
                    {formatCents(stats.marketCents)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className={gain >= 0 ? "text-emerald-400" : "text-rose-400"}>
                    {gain >= 0 ? "+" : ""}
                    {formatCents(gain)}
                  </span>
                  <Link
                    href={`/collection?binder=${col.id}`}
                    className="inline-flex items-center gap-1 font-medium text-amber-300 hover:text-amber-200"
                  >
                    View Cards <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}

        <div className="flex flex-col justify-between rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/25 p-5">
          <div>
            <span className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] font-medium uppercase text-zinc-300">
              Unassigned
            </span>
            <h2 className="mt-2 text-lg font-semibold text-zinc-200">Loose / Unassigned</h2>
            <p className="mt-1 text-xs text-zinc-500">
              Cards not yet placed into a binder or vault.
            </p>
          </div>
          <div className="mt-5 border-t border-zinc-800/60 pt-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-zinc-400">{unassigned.qty} cards</span>
              <span className="font-semibold tabular-nums text-zinc-200">
                {formatCents(unassigned.marketCents)}
              </span>
            </div>
            <div className="mt-1 flex justify-end text-xs">
              <Link
                href="/collection?binder=unassigned"
                className="inline-flex items-center gap-1 font-medium text-amber-300 hover:text-amber-200"
              >
                View Cards <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* MTG Set Completion Tracker */}
      <section
        aria-label="MTG Set Completion Tracker"
        className="mt-8 rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <CheckCircle2 className="h-4 w-4 text-amber-400" />
              MTG Set Completion Tracker
            </h2>
            <p className="text-xs text-zinc-400">
              Compare your MTG inventory against Scryfall checklists to see missing cards &amp; estimated cost.
            </p>
          </div>
          <form onSubmit={handleCheckSetCompletion} className="flex flex-wrap items-center gap-2">
            {ownedMtgSets.length > 0 && (
              <select
                value={ownedMtgSets.includes(setQuery) ? setQuery : ""}
                onChange={(e) => {
                  if (e.target.value) setSetQuery(e.target.value);
                }}
                aria-label="Select owned MTG set"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="">Owned MTG Sets...</option>
                {ownedMtgSets.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
            <input
              value={setQuery}
              onChange={(e) => setSetQuery(e.target.value)}
              placeholder="Set name or code (e.g. Alpha, DMU)"
              aria-label="MTG set name or code"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
            />
            <button
              type="submit"
              disabled={checkingSet || !setQuery.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              {checkingSet ? "Checking..." : "Check Set"}
            </button>
          </form>
        </div>

        {setError && (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {setError}
          </p>
        )}

        {setReport && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-semibold text-white">{setReport.setName}</span>{" "}
                <span className="uppercase text-zinc-500">({setReport.setCode})</span>
              </div>
              <div className="tabular-nums text-zinc-300">
                <strong className="text-amber-300">{setReport.ownedCount}</strong> /{" "}
                {setReport.totalCards} cards ({setReport.completionPercent}%) · Est. missing:{" "}
                <strong className="text-white">
                  {formatCents(setReport.estimatedMissingCostCents)}
                </strong>
              </div>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-amber-400 transition-all"
                style={{ width: `${setReport.completionPercent}%` }}
              />
            </div>

            {setReport.missingCards.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Missing Cards ({setReport.missingCards.length})
                </p>
                <ul className="max-h-48 divide-y divide-zinc-800/60 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 text-xs">
                  {setReport.missingCards.slice(0, 50).map((mc) => (
                    <li
                      key={`${mc.cardNumber}-${mc.name}`}
                      className="flex items-center justify-between py-2"
                    >
                      <span className="text-zinc-200">
                        <span className="text-zinc-500">#{mc.cardNumber}</span> {mc.name}
                      </span>
                      <span className="tabular-nums text-zinc-400">
                        {mc.usdCents ? formatCents(mc.usdCents) : "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {showModal && (
        <CollectionModal
          onClose={() => setShowModal(false)}
          onCreated={async () => {
            setShowModal(false);
            await refreshCollections();
          }}
        />
      )}
    </AppShell>
  );
}
