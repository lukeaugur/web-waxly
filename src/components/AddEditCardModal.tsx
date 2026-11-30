"use client";

import { useEffect, useState } from "react";
import { DollarSign, ExternalLink, Loader2, X } from "lucide-react";
import type { CardRow, CatalogSetRow, CollectionRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { findMatchingCard } from "@/lib/duplicates";
import { formatCents, parseDollarsToCents } from "@/lib/portfolio";
import type { ScannedCardDraft } from "@/lib/scanner";
import type { CatalogCardWithSet } from "@/lib/setCatalog";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import { buildTheCardApiQuery, type TheCardApiLookupResult } from "@/lib/thecardapi";
import {
  buildCardAttributes,
  BUY_THESES,
  BUY_THESIS_LABELS,
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CATEGORIES,
  CONDITIONS,
  parseCardAttributes,
  type BuyThesis,
  type CardCategory,
  type CardCondition,
  type CardStatus,
} from "@/lib/validation";
import { CatalogSearchBox, type CatalogMatch } from "./CatalogSearchBox";
import { PreGradeHintBanner } from "./cards/PreGradeHintBanner";
import { TheCardApiLookupPanel } from "./cards/TheCardApiLookupPanel";

interface AddEditCardModalProps {
  card: CardRow | null;
  initialDraft?: ScannedCardDraft | null;
  collections: CollectionRow[];
  existingCards?: CardRow[];
  enableRemoteDuplicateCheck?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function AddEditCardModal({
  card,
  initialDraft,
  collections,
  existingCards = [],
  enableRemoteDuplicateCheck = false,
  onClose,
  onSaved,
}: AddEditCardModalProps) {
  const attrs = card ? parseCardAttributes(card.attributes) : {};

  const [category, setCategory] = useState<CardCategory>(
    card?.category ?? initialDraft?.category ?? "mtg"
  );
  const [cardName, setCardName] = useState(card?.name ?? initialDraft?.name ?? "");
  const [setName, setSetName] = useState(card?.setName ?? initialDraft?.setName ?? "");
  const [cardNumber, setCardNumber] = useState(
    card?.cardNumber ?? initialDraft?.cardNumber ?? ""
  );
  const [year, setYear] = useState(
    card?.year ? String(card.year) : initialDraft?.year ? String(initialDraft.year) : ""
  );
  const [condition, setCondition] = useState<CardCondition>(
    card?.condition ?? initialDraft?.condition ?? "NM"
  );
  const [status, setStatus] = useState<CardStatus>(card?.status ?? initialDraft?.status ?? "vaulted");
  const [quantity, setQuantity] = useState(String(card?.quantity ?? 1));
  const [costBasis, setCostBasis] = useState(
    card ? (card.costBasisCents / 100).toFixed(2) : "0.00"
  );
  const [marketValue, setMarketValue] = useState(
    card
      ? (card.marketValueCents / 100).toFixed(2)
      : initialDraft?.marketValueCents
        ? (initialDraft.marketValueCents / 100).toFixed(2)
        : "0.00"
  );
  const [priceLocked, setPriceLocked] = useState(Boolean(card?.priceLocked));
  const [collectionId, setCollectionId] = useState(card?.collectionId ?? "");
  const [notes, setNotes] = useState(card?.notes ?? initialDraft?.notes ?? "");

  // MTG / Pokémon specific
  const [finish, setFinish] = useState<string>(
    typeof attrs.finish === "string" ? attrs.finish : "nonfoil"
  );

  // Sports specific
  const [player, setPlayer] = useState(
    typeof attrs.player === "string" ? attrs.player : initialDraft?.player ?? ""
  );
  const [team, setTeam] = useState(
    typeof attrs.team === "string" ? attrs.team : initialDraft?.team ?? ""
  );
  const [parallel, setParallel] = useState(
    typeof attrs.parallel === "string" ? attrs.parallel : initialDraft?.parallel ?? ""
  );
  const [isRookie, setIsRookie] = useState(
    Boolean(attrs.isRookie ?? initialDraft?.isRookie)
  );
  const [gradeCompany, setGradeCompany] = useState(
    typeof attrs.gradeCompany === "string"
      ? attrs.gradeCompany
      : initialDraft?.gradeCompany ?? ""
  );
  const [gradeValue, setGradeValue] = useState(
    typeof attrs.gradeValue === "string" ? attrs.gradeValue : initialDraft?.gradeValue ?? ""
  );
  const [certNumber] = useState(
    typeof attrs.certNumber === "string" ? attrs.certNumber : initialDraft?.certNumber ?? ""
  );
  const [imageUrl, setImageUrl] = useState(
    typeof attrs.imageUrl === "string" ? attrs.imageUrl : ""
  );
  const [buyThesis, setBuyThesis] = useState<string>(
    typeof attrs.buyThesis === "string" ? attrs.buyThesis : ""
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<CardRow | null>(null);

  // Local Set Catalog autofill state
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [setSuggestions, setSetSuggestions] = useState<CatalogSetRow[]>([]);
  const [showSetSuggestions, setShowSetSuggestions] = useState(false);
  const [localCardSuggestions, setLocalCardSuggestions] = useState<CatalogCardWithSet[]>([]);
  const [showCardSuggestions, setShowCardSuggestions] = useState(false);

  useEffect(() => {
    const q = setName.trim();
    if (q.length < 2 || !showSetSuggestions) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ category, q, limit: "8" });
        const res = await fetch(`/api/catalog/sets?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { sets?: CatalogSetRow[] };
          setSetSuggestions(data.sets ?? []);
        }
      } catch {
        // Ignore network/abort errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [category, setName, showSetSuggestions]);

  useEffect(() => {
    const q = cardName.trim();
    const numQ = cardNumber.trim();
    if (!showCardSuggestions || (q.length < 2 && !selectedSetId && numQ.length === 0)) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ category, limit: "10" });
        if (selectedSetId) params.set("setId", selectedSetId);
        if (q) params.set("q", q);
        else if (numQ) params.set("q", numQ);
        const res = await fetch(`/api/catalog/sets/cards?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { cards?: CatalogCardWithSet[] };
          setLocalCardSuggestions(data.cards ?? []);
        }
      } catch {
        // Ignore network/abort errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [category, selectedSetId, cardName, cardNumber, showCardSuggestions]);

  function applyLocalCatalogCard(item: CatalogCardWithSet) {
    setCardName(item.name);
    setSetName(item.setName);
    setSelectedSetId(item.setId);
    if (item.cardNumber) setCardNumber(item.cardNumber);
    if (item.year) setYear(String(item.year));
    if (item.marketValueCents > 0) {
      setMarketValue((item.marketValueCents / 100).toFixed(2));
    }
    if (item.imageUrl) setImageUrl(item.imageUrl);
    setShowCardSuggestions(false);
  }
  const [lookingUpPrice, setLookingUpPrice] = useState(false);
  const [priceResult, setPriceResult] = useState<TheCardApiLookupResult | null>(null);
  const [priceLookupError, setPriceLookupError] = useState<{
    message: string;
    missingKey?: boolean;
  } | null>(null);

  async function handlePriceLookup() {
    const query = buildTheCardApiQuery({
      name: cardName,
      year: year.trim() ? Number(year.trim()) : null,
      setName,
      cardNumber,
      parallel,
      gradeCompany,
      gradeValue,
    });
    if (!query) return;
    setLookingUpPrice(true);
    setPriceLookupError(null);
    setPriceResult(null);
    try {
      const res = await fetch(`/api/pricing/thecardapi?q=${encodeURIComponent(query)}`);
      const data = (await res.json()) as TheCardApiLookupResult & {
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        setPriceLookupError({
          message: data.error || "Price lookup failed",
          missingKey: data.code === "MISSING_API_KEY",
        });
        return;
      }
      setPriceResult(data);
    } catch {
      setPriceLookupError({ message: "Network error while fetching price." });
    } finally {
      setLookingUpPrice(false);
    }
  }

  function applyCatalogMatch(match: CatalogMatch, priceCents: number) {
    setCardName(match.name);
    setSetName(match.setName);
    setCardNumber(match.cardNumber);
    setYear(match.year ? String(match.year) : "");
    setMarketValue((priceCents / 100).toFixed(2));
    if (match.imageUrl) {
      setImageUrl(match.imageUrl);
    }
  }

  async function saveCard(skipDuplicateCheck = false) {
    setError(null);

    if (!card && !skipDuplicateCheck) {
      const candidate = {
        collectionId: collectionId || null,
        category,
        name: cardName.trim(),
        setName: setName.trim(),
        cardNumber: cardNumber.trim(),
        condition,
      };
      const localMatch =
        existingCards.length > 0 ? findMatchingCard(candidate, existingCards) : null;
      if (localMatch) {
        setDuplicateMatch(localMatch);
        return;
      }

      if (enableRemoteDuplicateCheck && candidate.name) {
        try {
          const params = new URLSearchParams({
            search: candidate.name,
            category: candidate.category,
            limit: "50",
          });
          const dupRes = await fetch(`/api/cards?${params.toString()}`);
          if (dupRes.ok) {
            const dupData = (await dupRes.json()) as { cards?: CardRow[] };
            const remoteMatch = findMatchingCard(candidate, dupData.cards ?? []);
            if (remoteMatch) {
              setDuplicateMatch(remoteMatch);
              return;
            }
          }
        } catch {
          // Non-blocking: continue saving if remote duplicate check fails
        }
      }
    }

    setDuplicateMatch(null);
    setSaving(true);

    try {
      const attributes = buildCardAttributes(category, {
        finish,
        player,
        team,
        parallel,
        isRookie,
        gradeCompany,
        gradeValue,
        certNumber,
        imageUrl,
        buyThesis: buyThesis as BuyThesis | "",
      });

      const payload = {
        collectionId: collectionId || null,
        category,
        name: cardName.trim(),
        setName: setName.trim(),
        cardNumber: cardNumber.trim(),
        year: year.trim() ? Number(year.trim()) : null,
        condition,
        status,
        quantity: Number(quantity) || 1,
        costBasisCents: parseDollarsToCents(costBasis),
        marketValueCents: parseDollarsToCents(marketValue),
        priceLocked,
        attributes,
        notes: notes.trim(),
      };

      const res = await fetch(card ? `/api/cards/${card.id}` : "/api/cards", {
        method: card ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to save card");
      }

      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save card");
    } finally {
      setSaving(false);
    }
  }

  async function handleMergeDuplicate() {
    if (!duplicateMatch) return;
    setSaving(true);
    setError(null);
    try {
      const addQty = Math.max(1, Number(quantity) || 1);
      const res = await fetch(`/api/cards/${duplicateMatch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: duplicateMatch.quantity + addQty,
          marketValueCents: parseDollarsToCents(marketValue),
        }),
      });
      if (!res.ok) throw new Error("Failed to merge duplicate card");
      setDuplicateMatch(null);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to merge duplicate card");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveCard(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={card ? "Edit Card" : "Add Card"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">
            {card ? "Edit Card" : "Add Card"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {duplicateMatch && (
          <div className="mb-4 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">
            <p className="font-medium">
              Matching card already in vault (Qty {duplicateMatch.quantity}). Merge quantity (+
              {Math.max(1, Number(quantity) || 1)}) or add as a separate row?
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleMergeDuplicate()}
                className="rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
              >
                Merge Quantity
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveCard(true)}
                className="rounded-lg border border-input bg-card px-3 py-1.5 font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                Add Separate
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CardCategory)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === "mtg"
                      ? "Magic: The Gathering"
                      : c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">
                Collection / Binder
              </label>
              <select
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">Unassigned</option>
                {collections.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <CatalogSearchBox
            category={category}
            finish={finish}
            onSelectMatch={applyCatalogMatch}
            onError={setError}
          />

          <div className="relative">
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Card Name *
            </label>
            <input
              required
              value={cardName}
              onFocus={() => setShowCardSuggestions(true)}
              onChange={(e) => {
                setCardName(e.target.value);
                setShowCardSuggestions(true);
              }}
              placeholder={category === "mtg" ? "Sheoldred, the Apocalypse" : "Shohei Ohtani"}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            {showCardSuggestions && localCardSuggestions.length > 0 && (
              <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-input bg-background p-1 shadow-xl">
                <div className="flex items-center justify-between px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <span>Installed Set Printings</span>
                  <button
                    type="button"
                    onClick={() => setShowCardSuggestions(false)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    Close
                  </button>
                </div>
                {localCardSuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => applyLocalCatalogCard(item)}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-muted"
                  >
                    <span className="truncate">
                      <strong className="text-foreground">{item.name}</strong>
                      <span className="ml-1.5 text-muted-foreground">
                        • {item.setName} {item.cardNumber ? `#${item.cardNumber}` : ""}{" "}
                        {item.year ? `(${item.year})` : ""}
                      </span>
                    </span>
                    {item.marketValueCents > 0 && (
                      <span className="ml-2 shrink-0 tabular-nums text-amber-700 dark:text-amber-300">
                        {formatCents(item.marketValueCents)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground/90">Set</label>
              <input
                value={setName}
                onFocus={() => setShowSetSuggestions(true)}
                onChange={(e) => {
                  setSetName(e.target.value);
                  setSelectedSetId(null);
                  setShowSetSuggestions(true);
                }}
                placeholder={category === "mtg" ? "Dominaria United" : "Topps Update"}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
              {showSetSuggestions && setSuggestions.length > 0 && (
                <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-input bg-background p-1 shadow-xl">
                  <div className="flex items-center justify-between px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <span>Catalog Sets</span>
                    <button
                      type="button"
                      onClick={() => setShowSetSuggestions(false)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      Close
                    </button>
                  </div>
                  {setSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSetName(s.name);
                        setSelectedSetId(s.id);
                        if (s.releaseYear && !year) setYear(String(s.releaseYear));
                        setShowSetSuggestions(false);
                        if (s.installed) setShowCardSuggestions(true);
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-muted"
                    >
                      <span className="truncate">
                        {s.name}{" "}
                        <span className="font-mono text-[10px] uppercase text-muted-foreground">
                          ({s.setCode})
                        </span>
                      </span>
                      <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                        {s.releaseYear ?? ""} {s.installed ? "• Installed" : ""}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Year</label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2023"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Card #</label>
              <input
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="107"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as CardCondition)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CardStatus)}
                aria-label="Status"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                {CARD_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {CARD_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Qty</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">
                Cost Basis ($)
              </label>
              <input
                value={costBasis}
                onChange={(e) => setCostBasis(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-foreground/90">
                  Market Value ($)
                </label>
                {cardName.trim() && (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handlePriceLookup()}
                      disabled={lookingUpPrice}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-700 dark:text-emerald-300 disabled:opacity-50"
                    >
                      {lookingUpPrice ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <DollarSign className="h-3 w-3" />
                      )}
                      Lookup Price
                    </button>
                    <a
                      href={getEbaySoldUrl(
                        buildCardCompQuery({
                          category,
                          name: cardName,
                          setName,
                          cardNumber,
                          year: year.trim() ? Number(year.trim()) : null,
                          attributes:
                            category === "mtg"
                              ? { finish }
                              : { parallel, isRookie, gradeCompany, gradeValue },
                        })
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:text-amber-200"
                    >
                      eBay Sold
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
              <input
                value={marketValue}
                onChange={(e) => setMarketValue(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
              <label className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={priceLocked}
                  onChange={(e) => setPriceLocked(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
                />
                Lock manual price (skip auto-sync)
              </label>
            </div>
          </div>

          <TheCardApiLookupPanel
            priceLookupError={priceLookupError}
            priceResult={priceResult}
            onCloseModal={onClose}
            onApplyMedian={setMarketValue}
          />

          {card && (() => {
            const syncInfo = getPriceSyncDisplay(card.lastPriceSyncAt, card.lastPriceSyncStatus);
            const toneClasses =
              syncInfo.tone === "emerald"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : syncInfo.tone === "amber"
                  ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
                  : syncInfo.tone === "rose"
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : "border-border bg-background text-muted-foreground";
            return (
              <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${toneClasses}`}>
                <span className="font-medium">{syncInfo.detailText}</span>
                <span className="rounded-md border border-current/25 px-2 py-0.5 text-[11px] font-semibold">
                  {syncInfo.badgeText}
                </span>
              </div>
            );
          })()}

          {initialDraft?.preGrade && <PreGradeHintBanner preGrade={initialDraft.preGrade} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">
                Buy Thesis (Journal)
              </label>
              <select
                value={buyThesis}
                onChange={(e) => setBuyThesis(e.target.value)}
                aria-label="Buy Thesis"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">None</option>
                {BUY_THESES.map((t) => (
                  <option key={t} value={t}>
                    {BUY_THESIS_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {category === "mtg" || category === "pokemon" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Finish</label>
              <select
                value={finish}
                onChange={(e) => setFinish(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="nonfoil">Nonfoil</option>
                <option value="foil">Foil</option>
                <option value="etched">Etched Foil</option>
              </select>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-background p-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Sports Details
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={player}
                  onChange={(e) => setPlayer(e.target.value)}
                  placeholder="Player"
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
                <input
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                  placeholder="Team"
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
                <input
                  value={parallel}
                  onChange={(e) => setParallel(e.target.value)}
                  placeholder="Parallel (e.g. Silver Prizm)"
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
                <label className="flex items-center gap-2 text-sm text-foreground/90">
                  <input
                    type="checkbox"
                    checked={isRookie}
                    onChange={(e) => setIsRookie(e.target.checked)}
                    className="h-4 w-4 rounded border-input bg-background"
                  />
                  Rookie Card (RC)
                </label>
                <input
                  value={gradeCompany}
                  onChange={(e) => setGradeCompany(e.target.value)}
                  placeholder="Grade Co. (PSA, BGS)"
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
                <input
                  value={gradeValue}
                  onChange={(e) => setGradeValue(e.target.value)}
                  placeholder="Grade (e.g. 10, 9.5)"
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground/90 hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {saving ? "Saving..." : card ? "Save Changes" : "Add Card"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
