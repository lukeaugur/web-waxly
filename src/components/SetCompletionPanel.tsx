"use client";

import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Layers, Plus, Trash2 } from "lucide-react";
import type { CatalogSetRow, CollectionRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { getCategoryLabel } from "@/lib/categories";
import { formatCents } from "@/lib/portfolio";
import type { ScannedCardDraft } from "@/lib/scanner";
import {
  computeSetCompletion,
  summarizeOwnedSets,
  type SetCompletionCardInput,
  type TrackedMasterSet,
} from "@/lib/setCompletion";
import { CATEGORIES, type CardCategory } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AddEditCardModal } from "./AddEditCardModal";
import { SetAutocompleteDropdown } from "./catalog/SetAutocompleteDropdown";

interface SetCompletionPanelProps {
  initialMasterSets: TrackedMasterSet[];
  cards: SetCompletionCardInput[];
  collections?: CollectionRow[];
  onCardAdded?: () => void;
}

type SetCompletionResult = ReturnType<typeof computeSetCompletion>;
type MissingChecklistCard = SetCompletionResult["missingCards"][number];

function MissingCardRow({
  masterSet,
  card,
  onSelectDraft,
}: {
  masterSet: TrackedMasterSet;
  card: MissingChecklistCard;
  onSelectDraft: (draft: ScannedCardDraft) => void;
}) {
  const compsUrl = getEbaySoldUrl(
    buildCardCompQuery({
      category: masterSet.category,
      name: card.name,
      setName: masterSet.setName,
      cardNumber: card.number,
    })
  );

  function buildDraft(status: "vaulted" | "wanted"): ScannedCardDraft {
    return {
      category: masterSet.category,
      setName: masterSet.setName,
      cardNumber: card.number,
      name: card.name,
      marketValueCents: card.estimatedCents,
      status,
    };
  }

  return (
    <li className="flex items-center justify-between gap-2 rounded-md bg-card px-2.5 py-1.5 text-foreground/90">
      <span className="min-w-0 truncate">
        {card.number ? `#${card.number} ` : ""}
        {card.name}
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        {card.estimatedCents !== undefined && (
          <span className="tabular-nums text-muted-foreground">
            {formatCents(card.estimatedCents)}
          </span>
        )}
        <button
          type="button"
          onClick={() => onSelectDraft(buildDraft("vaulted"))}
          title={`Add ${card.name} to Vault`}
          className="inline-flex items-center gap-1 rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 transition hover:bg-amber-400/20"
        >
          <Plus className="h-3 w-3" />
          Vault
        </button>
        <button
          type="button"
          onClick={() => onSelectDraft(buildDraft("wanted"))}
          title={`Add ${card.name} to Want List`}
          className="inline-flex items-center gap-1 rounded border border-input bg-card px-1.5 py-0.5 text-[10px] font-medium text-foreground/90 transition hover:border-amber-400/40 hover:text-amber-700 dark:text-amber-300"
        >
          <BookmarkPlus className="h-3 w-3" />
          Want
        </button>
        <a
          href={compsUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Check eBay sold comps for ${card.name}`}
          className="inline-flex items-center gap-1 rounded border border-input bg-card px-1.5 py-0.5 text-[10px] font-medium text-foreground/90 transition hover:border-zinc-500 hover:text-foreground"
        >
          <ExternalLink className="h-3 w-3" />
          Comps
        </a>
      </div>
    </li>
  );
}

function MasterSetCard({
  item,
  isExpanded,
  onToggleExpand,
  onDelete,
  onSelectDraft,
}: {
  item: SetCompletionResult;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onDelete: () => void;
  onSelectDraft: (draft: ScannedCardDraft) => void;
}) {
  const { masterSet } = item;
  const isComplete = item.completionPercent >= 100;

  return (
    <div className="rounded-xl border border-border bg-background p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">{masterSet.setName}</span>
            <span className="rounded-md border border-input bg-card px-2 py-0.5 text-[10px] font-medium text-foreground/90">
              {getCategoryLabel(masterSet.category)}
            </span>
            {isComplete && (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Complete
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {item.ownedCount} / {item.targetCount} unique cards ({item.completionPercent}%)
          </p>
        </div>

        <button
          type="button"
          onClick={onDelete}
          aria-label={`Remove ${masterSet.setName} tracker`}
          className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-rose-500/10 hover:text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full transition-all ${isComplete ? "bg-emerald-400" : "bg-amber-400"}`}
          style={{ width: `${Math.min(100, item.completionPercent)}%` }}
        />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-[11px] text-muted-foreground">Owned Value</div>
          <div className="font-medium text-foreground tabular-nums">
            {formatCents(item.ownedMarketCents)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Missing</div>
          <div className="font-medium text-foreground tabular-nums">{item.missingCount} cards</div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Est. to Complete</div>
          <div className="font-medium text-amber-700 dark:text-amber-300 tabular-nums">
            {formatCents(item.estimatedCostToCompleteCents)}
          </div>
        </div>
      </div>

      {item.missingCards.length > 0 && (
        <div className="mt-3 border-t border-border pt-2.5">
          <button
            type="button"
            onClick={onToggleExpand}
            className="flex w-full items-center justify-between text-xs font-medium text-muted-foreground hover:text-amber-700 dark:text-amber-300"
          >
            <span>Missing Cards Checklist ({item.missingCards.length})</span>
            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {isExpanded && (
            <ul className="mt-2 max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {item.missingCards.slice(0, 100).map((mc, idx) => (
                <MissingCardRow
                  key={`${mc.number ?? idx}-${mc.name}`}
                  masterSet={masterSet}
                  card={mc}
                  onSelectDraft={onSelectDraft}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Tracks master set completion progress, missing cards, and estimated cost to complete. */
export function SetCompletionPanel({
  initialMasterSets,
  cards,
  collections = [],
  onCardAdded,
}: SetCompletionPanelProps) {
  const [masterSets, setMasterSets] = useState<TrackedMasterSet[]>(initialMasterSets);
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<CardCategory>("mtg");
  const [setName, setSetName] = useState("");
  const [setCode, setSetCode] = useState("");
  const [targetCardCount, setTargetCardCount] = useState("100");
  const [fetchChecklist, setFetchChecklist] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<ScannedCardDraft | null>(null);
  const [setSuggestions, setSetSuggestions] = useState<CatalogSetRow[]>([]);
  const [showSetSuggestions, setShowSetSuggestions] = useState(false);

  useEffect(() => {
    const q = setName.trim();
    if (!showForm || !showSetSuggestions || q.length < 2) return;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          category,
          q,
          limit: "8",
          autoSync: "true",
        });
        const res = await fetch(`/api/catalog/sets?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { sets?: CatalogSetRow[] };
          setSetSuggestions(data.sets ?? []);
        }
      } catch {
        // Ignore transient autocomplete errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [category, setName, showForm, showSetSuggestions]);

  const completions = useMemo(
    () => masterSets.map((ms) => computeSetCompletion(ms, cards)),
    [masterSets, cards]
  );

  const untrackedOwnedSets = useMemo(() => {
    const trackedKeys = new Set(
      masterSets.map((s) => `${s.category}::${s.setName.trim().toLowerCase()}`)
    );
    return summarizeOwnedSets(cards)
      .filter((s) => !trackedKeys.has(`${s.category}::${s.setName.trim().toLowerCase()}`))
      .slice(0, 6);
  }, [cards, masterSets]);

  async function handleSaveSet(e: React.FormEvent) {
    e.preventDefault();
    const countNum = Number.parseInt(targetCardCount, 10);
    if (!setName.trim() || Number.isNaN(countNum) || countNum < 1) {
      setError("Enter a set name and a target card count of at least 1.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          setName: setName.trim(),
          setCode: setCode.trim() || undefined,
          targetCardCount: countNum,
          fetchChecklist: fetchChecklist && Boolean(setCode.trim()),
        }),
      });
      const data = (await res.json()) as { masterSets?: TrackedMasterSet[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to save master set");
      }
      if (data.masterSets) setMasterSets(data.masterSets);
      setSetName("");
      setSetCode("");
      setTargetCardCount("100");
      setFetchChecklist(false);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save master set");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSet(id: string) {
    const res = await fetch(`/api/sets?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      const data = (await res.json()) as { masterSets?: TrackedMasterSet[] };
      if (data.masterSets) {
        setMasterSets(data.masterSets);
      } else {
        setMasterSets((prev) => prev.filter((s) => s.id !== id));
      }
    }
  }

  return (
    <Card className="mt-8">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-amber-400" />
            Master Set Completion
          </CardTitle>
          <CardDescription className="mt-0.5">
            Track master set progress, missing cards, and estimated cost to complete.
          </CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => setShowForm((prev) => !prev)}
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? "Close Form" : "Track Master Set"}
        </Button>
      </CardHeader>
      <CardContent>

      {untrackedOwnedSets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Quick Track:
          </span>
          {untrackedOwnedSets.map((s) => (
            <button
              key={`${s.category}-${s.setName}`}
              type="button"
              onClick={() => {
                setCategory(s.category);
                setSetName(s.setName);
                setTargetCardCount(String(Math.max(s.uniqueCount * 2, 50)));
                setShowForm(true);
              }}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground/90 transition hover:border-amber-400/40 hover:text-amber-700 dark:text-amber-300"
            >
              + {s.setName} ({s.uniqueCount} owned)
            </button>
          ))}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSaveSet(e)}
          className="mt-4 rounded-xl border border-border bg-background p-4"
        >
          {error && (
            <div className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Category</label>
              <select
                aria-label="Master set category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CardCategory)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getCategoryLabel(cat)}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative">
              <label className="mb-1 block text-xs font-medium text-foreground/90">Set Name *</label>
              <input
                required
                aria-label="Master set name"
                value={setName}
                onFocus={() => setShowSetSuggestions(true)}
                onChange={(e) => {
                  setSetName(e.target.value);
                  setShowSetSuggestions(true);
                }}
                placeholder="e.g. Foundations, 151, Topps Chrome"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              />
              {showSetSuggestions && (
                <SetAutocompleteDropdown
                  sets={setSuggestions}
                  onSelect={(s) => {
                    setSetName(s.name);
                    setSetCode(s.setCode);
                    if (s.cardCount > 0) setTargetCardCount(String(s.cardCount));
                    setFetchChecklist(true);
                    setShowSetSuggestions(false);
                  }}
                  onClose={() => setShowSetSuggestions(false)}
                />
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">
                Target Card Count *
              </label>
              <input
                required
                type="number"
                min={1}
                max={5000}
                aria-label="Master set target count"
                value={targetCardCount}
                onChange={(e) => setTargetCardCount(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">
                Set Code (Optional)
              </label>
              <input
                aria-label="Master set code"
                value={setCode}
                onChange={(e) => setSetCode(e.target.value)}
                placeholder="e.g. fdn, sv03.5"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            {(category === "mtg" ||
              category === "pokemon" ||
              category === "yugioh" ||
              category === "lorcana") && (
              <label className="flex items-center gap-2 text-xs text-foreground/90">
                <input
                  type="checkbox"
                  checked={fetchChecklist}
                  onChange={(e) => setFetchChecklist(e.target.checked)}
                  className="h-4 w-4 rounded border-input bg-background accent-amber-400"
                />
                Autofill official checklist from catalog (uses Set Code)
              </label>
            )}
            <Button
              type="submit"
              size="lg"
              disabled={saving}
              className="ml-auto"
            >
              {saving ? "Saving..." : "Save Set Tracker"}
            </Button>
          </div>
        </form>
      )}

      {completions.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border bg-background px-4 py-8 text-center text-xs text-muted-foreground">
          No master sets tracked yet. Click <strong className="text-foreground/90">Track Master Set</strong> or choose a quick-track set above.
        </div>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {completions.map((item) => (
            <MasterSetCard
              key={item.masterSet.id}
              item={item}
              isExpanded={expandedId === item.masterSet.id}
              onToggleExpand={() =>
                setExpandedId(expandedId === item.masterSet.id ? null : item.masterSet.id)
              }
              onDelete={() => void handleDeleteSet(item.masterSet.id)}
              onSelectDraft={setPendingDraft}
            />
          ))}
        </div>
      )}

      {pendingDraft && (
        <AddEditCardModal
          card={null}
          initialDraft={pendingDraft}
          collections={collections}
          onClose={() => setPendingDraft(null)}
          onSaved={() => {
            setPendingDraft(null);
            onCardAdded?.();
          }}
        />
      )}
      </CardContent>
    </Card>
  );
}
