"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FolderPlus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
      needsSetup={false}
      actions={
        <Button
          type="button"
          size="sm"
          onClick={() => setShowModal(true)}
          className="h-9 gap-1.5 font-semibold"
        >
          <FolderPlus className="h-4 w-4" />
          New Binder
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((col) => {
          const stats = statsByCollection[col.id] ?? { qty: 0, marketCents: 0, costCents: 0 };
          const gain = stats.marketCents - stats.costCents;
          return (
            <Card key={col.id} className="flex flex-col justify-between py-5">
              <CardContent className="flex h-full flex-col justify-between px-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge
                        variant="outline"
                        className="border-amber-500/30 bg-amber-500/10 text-[11px] uppercase text-amber-700 dark:text-amber-300"
                      >
                        {col.type}
                      </Badge>
                      <h2 className="mt-2 text-lg font-semibold text-foreground">{col.name}</h2>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(col.id)}
                      aria-label={`Delete ${col.name}`}
                      className="h-8 w-8 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {col.description && (
                    <p className="mt-1 text-xs text-muted-foreground">{col.description}</p>
                  )}
                </div>

                <div className="mt-5 border-t border-border pt-4">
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

        <Card className="flex flex-col justify-between border-dashed bg-card/50 py-5">
          <CardContent className="flex h-full flex-col justify-between px-5">
            <div>
              <Badge variant="secondary" className="text-[11px] uppercase">
                Unassigned
              </Badge>
              <h2 className="mt-2 text-lg font-semibold text-foreground">Loose / Unassigned</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Cards not yet placed into a binder or vault.
              </p>
            </div>
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{unassigned.qty} cards</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatCents(unassigned.marketCents)}
                </span>
              </div>
              <div className="mt-1 flex justify-end text-xs">
                <Link
                  href="/collection?binder=unassigned"
                  className="inline-flex items-center gap-1 font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
                >
                  View Cards <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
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
