"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FolderPlus, Trash2 } from "lucide-react";
import type { CardRow, CollectionRow } from "@/db/schema";
import type { BinderCollectionStats } from "@/lib/bindersQuery";
import { formatCents } from "@/lib/portfolio";
import type { SetCompletionCardInput, TrackedMasterSet } from "@/lib/setCompletion";
import { isOwnedCardStatus } from "@/lib/validation";
import { AppShell } from "./AppShell";
import { CollectionModal } from "./CollectionModal";
import { SetCompletionPanel } from "./SetCompletionPanel";

interface BindersViewProps {
  initialCollections: CollectionRow[];
  cards?: Array<Partial<CardRow> & SetCompletionCardInput>;
  initialStatsByCollection?: Record<string, BinderCollectionStats>;
  initialMasterSets?: TrackedMasterSet[];
}

export function BindersView({
  initialCollections,
  cards = [],
  initialStatsByCollection,
  initialMasterSets = [],
}: BindersViewProps) {
  const router = useRouter();
  const [collections, setCollections] = useState<CollectionRow[]>(initialCollections);
  const [showModal, setShowModal] = useState(false);

  const statsByCollection = useMemo(() => {
    if (initialStatsByCollection) return initialStatsByCollection;
    const map: Record<string, BinderCollectionStats> = {};
    for (const c of cards) {
      if (!isOwnedCardStatus(c.status)) continue;
      const key = c.collectionId ?? "unassigned";
      if (!map[key]) map[key] = { qty: 0, marketCents: 0, costCents: 0 };
      map[key].qty += c.quantity;
      map[key].marketCents += c.marketValueCents * c.quantity;
      map[key].costCents += c.costBasisCents * c.quantity;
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

      <SetCompletionPanel
        initialMasterSets={initialMasterSets}
        cards={cards}
        collections={collections}
        onCardAdded={() => router.refresh()}
      />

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
