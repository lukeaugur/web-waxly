"use client";

import { useEffect, useState } from "react";
import { DollarSign, ExternalLink, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { CardRow, CatalogSetRow, CollectionRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { findMatchingCard } from "@/lib/duplicates";
import { formatCents, parseDollarsToCents } from "@/lib/portfolio";
import { computeAskSpreadPercent } from "@/lib/pricing/normalize";
import type { ScannedCardDraft } from "@/lib/scanner";
import type { CatalogCardWithSet } from "@/lib/setCatalog";
import type { DisambiguatedCardMatch } from "@/lib/pricing/disambiguate";
import {
  buildCardAttributes,
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CATEGORIES,
  CONDITIONS,
  parseCardAttributes,
  type BuyThesis,
  type CardCategory,
  type CardCondition,
  type CardStatus,
  type CostBasisSource,
} from "@/lib/cardConstants";
import { getCategoryLabel } from "@/lib/cardConstants";
import { CatalogSearchBox, type CatalogMatch } from "./CatalogSearchBox";
import { CardAttributesSection } from "./cards/CardAttributesSection";
import { CardPriceSyncBadge } from "./cards/CardPriceSyncBadge";
import { CardSetAndNameFields } from "./cards/CardSetAndNameFields";
import { PreGradeHintBanner } from "./cards/PreGradeHintBanner";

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
  const [costBasisSource, setCostBasisSource] = useState<CostBasisSource>(
    card?.costBasisSource ?? "unknown"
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
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showSaleDialog, setShowSaleDialog] = useState(false);
  const [salePriceInput, setSalePriceInput] = useState(
    card ? (card.marketValueCents / 100).toFixed(2) : "0.00"
  );
  const [saleQtyInput, setSaleQtyInput] = useState(String(card?.quantity ?? 1));
  const [salePlatformInput, setSalePlatformInput] = useState("");
  const [saleFeesInput, setSaleFeesInput] = useState("0.00");
  const [saleError, setSaleError] = useState<string | null>(null);

  const [initialSnapshot] = useState(() => ({
    category: card?.category ?? initialDraft?.category ?? "mtg",
    cardName: card?.name ?? initialDraft?.name ?? "",
    setName: card?.setName ?? initialDraft?.setName ?? "",
    cardNumber: card?.cardNumber ?? initialDraft?.cardNumber ?? "",
    year: card?.year ? String(card.year) : initialDraft?.year ? String(initialDraft.year) : "",
    condition: card?.condition ?? initialDraft?.condition ?? "NM",
    status: card?.status ?? initialDraft?.status ?? "vaulted",
    quantity: String(card?.quantity ?? 1),
    costBasis: card ? (card.costBasisCents / 100).toFixed(2) : "0.00",
    costBasisSource: card?.costBasisSource ?? "unknown",
    marketValue: card
      ? (card.marketValueCents / 100).toFixed(2)
      : initialDraft?.marketValueCents
        ? (initialDraft.marketValueCents / 100).toFixed(2)
        : "0.00",
    priceLocked: Boolean(card?.priceLocked),
    collectionId: card?.collectionId ?? "",
    notes: card?.notes ?? initialDraft?.notes ?? "",
    finish: typeof attrs.finish === "string" ? attrs.finish : "nonfoil",
    player: typeof attrs.player === "string" ? attrs.player : initialDraft?.player ?? "",
    team: typeof attrs.team === "string" ? attrs.team : initialDraft?.team ?? "",
    parallel: typeof attrs.parallel === "string" ? attrs.parallel : initialDraft?.parallel ?? "",
    isRookie: Boolean(attrs.isRookie ?? initialDraft?.isRookie),
    gradeCompany:
      typeof attrs.gradeCompany === "string"
        ? attrs.gradeCompany
        : initialDraft?.gradeCompany ?? "",
    gradeValue:
      typeof attrs.gradeValue === "string" ? attrs.gradeValue : initialDraft?.gradeValue ?? "",
    imageUrl: typeof attrs.imageUrl === "string" ? attrs.imageUrl : "",
    buyThesis: typeof attrs.buyThesis === "string" ? attrs.buyThesis : "",
  }));

  const hasUnsavedChanges =
    category !== initialSnapshot.category ||
    cardName !== initialSnapshot.cardName ||
    setName !== initialSnapshot.setName ||
    cardNumber !== initialSnapshot.cardNumber ||
    year !== initialSnapshot.year ||
    condition !== initialSnapshot.condition ||
    status !== initialSnapshot.status ||
    quantity !== initialSnapshot.quantity ||
    costBasis !== initialSnapshot.costBasis ||
    costBasisSource !== initialSnapshot.costBasisSource ||
    marketValue !== initialSnapshot.marketValue ||
    priceLocked !== initialSnapshot.priceLocked ||
    collectionId !== initialSnapshot.collectionId ||
    notes !== initialSnapshot.notes ||
    finish !== initialSnapshot.finish ||
    player !== initialSnapshot.player ||
    team !== initialSnapshot.team ||
    parallel !== initialSnapshot.parallel ||
    isRookie !== initialSnapshot.isRookie ||
    gradeCompany !== initialSnapshot.gradeCompany ||
    gradeValue !== initialSnapshot.gradeValue ||
    imageUrl !== initialSnapshot.imageUrl ||
    buyThesis !== initialSnapshot.buyThesis;

  function requestClose() {
    if (saving) return;
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || showDiscardConfirm || showSaleDialog) return;
      e.preventDefault();
      if (saving) return;
      if (hasUnsavedChanges) {
        setShowDiscardConfirm(true);
      } else {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasUnsavedChanges, onClose, saving, showDiscardConfirm, showSaleDialog]);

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
        const params = new URLSearchParams({ category, q, limit: "8", autoSync: "true" });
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
        if (selectedSetId) {
          params.set("setId", selectedSetId);
          params.set("autoCache", "true");
        }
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
  const [identifyMatch, setIdentifyMatch] = useState<DisambiguatedCardMatch | null>(null);
  const [priceLookupError, setPriceLookupError] = useState<string | null>(null);

  async function handlePriceLookup() {
    if (!cardName.trim()) return;
    setLookingUpPrice(true);
    setPriceLookupError(null);
    setIdentifyMatch(null);
    try {
      const res = await fetch("/api/pricing/identify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          name: cardName.trim(),
          setName: setName.trim() || undefined,
          cardNumber: cardNumber.trim() || undefined,
          year: year.trim() ? Number(year.trim()) : null,
          visualHints: parallel.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        match?: DisambiguatedCardMatch | null;
        error?: string;
      };
      if (!res.ok) {
        setPriceLookupError(data.error || "Web identification failed");
        return;
      }
      if (!data.configured) {
        setPriceLookupError("Configure a SearXNG URL in Configuration → Pricing to enable web lookup.");
        return;
      }
      if (!data.match) {
        setPriceLookupError("No matching card comps found via SearXNG.");
        return;
      }
      setIdentifyMatch(data.match);
    } catch {
      setPriceLookupError("Network error while identifying card.");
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
        costBasisSource,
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
    if (card && initialSnapshot.status !== "sold" && status === "sold") {
      setSalePriceInput(marketValue);
      setSaleQtyInput(String(Math.max(1, Number(quantity) || card.quantity || 1)));
      setSaleError(null);
      setShowSaleDialog(true);
      return;
    }
    await saveCard(false);
  }

  async function handleConfirmSale(e: React.FormEvent) {
    e.preventDefault();
    if (!card) return;
    setSaleError(null);
    const qtyToSell = Math.max(1, Math.min(card.quantity, Number(saleQtyInput) || 1));
    const salePriceCents = parseDollarsToCents(salePriceInput);
    const feesCents = parseDollarsToCents(saleFeesInput);

    setSaving(true);
    try {
      const res = await fetch(`/api/cards/${card.id}/sell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantitySold: qtyToSell,
          salePriceCents,
          feesCents,
          shippingCents: 0,
          platform: salePlatformInput.trim(),
          notes: notes.trim(),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to record card sale");
      }
      setShowSaleDialog(false);
      onSaved();
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Failed to record card sale");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={card ? "Edit Card" : "Add Card"}
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-semibold text-foreground">
              {card ? "Edit Card" : "Add Card"}
            </h2>
            {hasUnsavedChanges && (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                Unsaved changes
              </Badge>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={requestClose}
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-4">
          {duplicateMatch && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <p className="font-medium">
                Matching card already in vault (Qty {duplicateMatch.quantity}). Merge quantity (+
                {Math.max(1, Number(quantity) || 1)}) or add as a separate row?
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleMergeDuplicate()}
                >
                  Increment Quantity (+{Math.max(1, Number(quantity) || 1)})
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => setDuplicateMatch(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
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
                    {c === "mtg" ? "Magic: The Gathering" : getCategoryLabel(c)}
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

          <CardSetAndNameFields
            category={category}
            cardName={cardName}
            onCardNameChange={setCardName}
            showCardSuggestions={showCardSuggestions}
            onShowCardSuggestionsChange={setShowCardSuggestions}
            localCardSuggestions={localCardSuggestions}
            onApplyLocalCard={applyLocalCatalogCard}
            setName={setName}
            onSetNameChange={setSetName}
            onClearSelectedSet={() => setSelectedSetId(null)}
            showSetSuggestions={showSetSuggestions}
            onShowSetSuggestionsChange={setShowSetSuggestions}
            setSuggestions={setSuggestions}
            onSelectSetSuggestion={(s) => {
              setSetName(s.name);
              setSelectedSetId(s.id);
              if (s.releaseYear && !year) setYear(String(s.releaseYear));
              setShowSetSuggestions(false);
              if (s.installed) setShowCardSuggestions(true);
            }}
            year={year}
            onYearChange={setYear}
          />

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Card #</label>
              <input
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="107"
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as CardCondition)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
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
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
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
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-foreground/90">
                  Cost Basis ($)
                </label>
                <span className="text-[11px] capitalize text-muted-foreground">
                  {costBasisSource === "pulled"
                    ? "Pack Pull"
                    : costBasisSource === "estimated"
                      ? "Est. Sold"
                      : costBasisSource}
                </span>
              </div>
              <input
                value={costBasis}
                onChange={(e) => {
                  const next = e.target.value;
                  setCostBasis(next);
                  setCostBasisSource(parseDollarsToCents(next) > 0 ? "manual" : "unknown");
                }}
                placeholder="0.00"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCostBasis(marketValue || "0.00");
                    setCostBasisSource(
                      parseDollarsToCents(marketValue) > 0 ? "estimated" : "unknown"
                    );
                  }}
                  className="rounded border border-input bg-card px-2 py-0.5 text-[11px] font-medium text-foreground/85 hover:border-amber-400/50 hover:text-foreground"
                >
                  Use Sold Value
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCostBasis("0.00");
                    setCostBasisSource("pulled");
                  }}
                  className="rounded border border-input bg-card px-2 py-0.5 text-[11px] font-medium text-foreground/85 hover:border-amber-400/50 hover:text-foreground"
                >
                  Pack Pull ($0)
                </button>
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-foreground/90">
                  Sold Market Value ($)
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
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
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
              {card && card.listedPriceCents > 0 && (
                <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                  Active Listed: {formatCents(card.listedPriceCents)}
                  {(() => {
                    const spread = computeAskSpreadPercent(
                      card.marketValueCents,
                      card.listedPriceCents
                    );
                    if (spread === null) return "";
                    return ` (${spread >= 0 ? "+" : ""}${spread}% vs. Sold)`;
                  })()}
                </p>
              )}
            </div>
          </div>

          {(priceLookupError || identifyMatch) && (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              {priceLookupError && (
                <p className="text-muted-foreground">{priceLookupError}</p>
              )}
              {identifyMatch && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {identifyMatch.sourceTitle}
                    </p>
                    <p className="text-muted-foreground">
                      {[
                        identifyMatch.year ? String(identifyMatch.year) : "",
                        identifyMatch.setName ?? "",
                        identifyMatch.cardNumber ? `#${identifyMatch.cardNumber}` : "",
                        identifyMatch.estimatedCents
                          ? `Est. ${formatCents(identifyMatch.estimatedCents)}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (identifyMatch.year && !year.trim()) {
                        setYear(String(identifyMatch.year));
                      }
                      if (identifyMatch.setName && !setName.trim()) {
                        setSetName(identifyMatch.setName);
                      }
                      if (identifyMatch.cardNumber && !cardNumber.trim()) {
                        setCardNumber(identifyMatch.cardNumber);
                      }
                      if (identifyMatch.estimatedCents) {
                        setMarketValue((identifyMatch.estimatedCents / 100).toFixed(2));
                      }
                    }}
                  >
                    Apply Match
                  </Button>
                </div>
              )}
            </div>
          )}

          {card && (
            <CardPriceSyncBadge
              lastPriceSyncAt={card.lastPriceSyncAt}
              lastPriceSyncStatus={card.lastPriceSyncStatus}
            />
          )}

          {initialDraft?.preGrade && <PreGradeHintBanner preGrade={initialDraft.preGrade} />}

          <CardAttributesSection
            category={category}
            buyThesis={buyThesis}
            onBuyThesisChange={setBuyThesis}
            finish={finish}
            onFinishChange={setFinish}
            player={player}
            onPlayerChange={setPlayer}
            team={team}
            onTeamChange={setTeam}
            parallel={parallel}
            onParallelChange={setParallel}
            isRookie={isRookie}
            onIsRookieChange={setIsRookie}
            gradeCompany={gradeCompany}
            onGradeCompanyChange={setGradeCompany}
            gradeValue={gradeValue}
            onGradeValueChange={setGradeValue}
          />

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">Notes</label>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-14 max-h-40 bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>

          </div>

          <div className="flex shrink-0 justify-end gap-3 border-t border-border bg-card px-6 py-4">
            <Button type="button" variant="outline" size="lg" onClick={requestClose}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={saving}>
              {saving ? "Saving..." : card ? "Save Changes" : "Add Card"}
            </Button>
          </div>
        </form>
      </div>

      <Dialog open={showDiscardConfirm} onOpenChange={setShowDiscardConfirm}>
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Discard unsaved changes?</DialogTitle>
            <DialogDescription>
              You have unsaved edits to this card. If you close now, your changes will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowDiscardConfirm(false)}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setShowDiscardConfirm(false);
                onClose();
              }}
            >
              Discard changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSaleDialog} onOpenChange={setShowSaleDialog}>
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <form onSubmit={handleConfirmSale}>
            <DialogHeader>
              <DialogTitle>Record Card Sale</DialogTitle>
              <DialogDescription>
                Enter the sale price for <strong>{cardName || card?.name}</strong>. It will be
                logged in Transactions and archived from your active Collection.
              </DialogDescription>
            </DialogHeader>

            {saleError && (
              <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {saleError}
              </div>
            )}

            <div className="my-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sale-price-input"
                  className="mb-1 block text-xs font-medium text-foreground/90"
                >
                  Sale Price / Unit ($)
                </label>
                <input
                  id="sale-price-input"
                  type="text"
                  inputMode="decimal"
                  required
                  value={salePriceInput}
                  onChange={(e) => setSalePriceInput(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground tabular-nums focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="sale-qty-input"
                  className="mb-1 block text-xs font-medium text-foreground/90"
                >
                  Qty Sold (max {card?.quantity ?? 1})
                </label>
                <input
                  id="sale-qty-input"
                  type="number"
                  min={1}
                  max={card?.quantity ?? 1}
                  value={saleQtyInput}
                  onChange={(e) => setSaleQtyInput(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground tabular-nums focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="sale-platform-input"
                  className="mb-1 block text-xs font-medium text-foreground/90"
                >
                  Platform (optional)
                </label>
                <input
                  id="sale-platform-input"
                  type="text"
                  value={salePlatformInput}
                  onChange={(e) => setSalePlatformInput(e.target.value)}
                  placeholder="eBay, Local, TCGplayer..."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div>
                <label
                  htmlFor="sale-fees-input"
                  className="mb-1 block text-xs font-medium text-foreground/90"
                >
                  Fees ($)
                </label>
                <input
                  id="sale-fees-input"
                  type="text"
                  inputMode="decimal"
                  value={saleFeesInput}
                  onChange={(e) => setSaleFeesInput(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground tabular-nums focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setShowSaleDialog(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Recording..." : "Confirm Sale"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
