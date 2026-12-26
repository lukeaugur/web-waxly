"use client";

import { useEffect, useState } from "react";
import type { z } from "zod";
import type { CardRow, CatalogSetRow } from "@/db/schema";
import { computeWeightedUnitCostCents, findMatchingCard } from "@/lib/duplicates";
import { tryParseDollarsToCents } from "@/lib/portfolio";
import type { ScannedCardDraft } from "@/lib/scanner";
import type { CatalogCardWithSet } from "@/lib/setCatalog";
import type {
  DisambiguateCardResponse,
  DisambiguatedCardMatch,
} from "@/lib/pricing/disambiguate";
import type { sellCardSchema } from "@/lib/validation";
import {
  buildCardAttributes,
  parseCardAttributes,
  type BuyThesis,
  type CardCategory,
  type CardCondition,
  type CardStatus,
  type CostBasisSource,
} from "@/lib/cardConstants";
import type { CatalogMatch } from "../CatalogSearchBox";

export interface UseCardFormOptions {
  card: CardRow | null;
  initialDraft?: ScannedCardDraft | null;
  fromScanner?: boolean;
  existingCards: CardRow[];
  enableRemoteDuplicateCheck: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function useCardForm({
  card,
  initialDraft,
  fromScanner = false,
  existingCards,
  enableRemoteDuplicateCheck,
  onClose,
  onSaved,
}: UseCardFormOptions) {
  const [showPostScanSaved, setShowPostScanSaved] = useState(false);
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
  const [status, setStatus] = useState<CardStatus>(
    card?.status ?? initialDraft?.status ?? "vaulted"
  );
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
    typeof attrs.player === "string" ? attrs.player : (initialDraft?.player ?? "")
  );
  const [team, setTeam] = useState(
    typeof attrs.team === "string" ? attrs.team : (initialDraft?.team ?? "")
  );
  const [parallel, setParallel] = useState(
    typeof attrs.parallel === "string" ? attrs.parallel : (initialDraft?.parallel ?? "")
  );
  const [variation, setVariation] = useState(
    typeof attrs.variation === "string"
      ? attrs.variation
      : typeof attrs.subset === "string"
        ? attrs.subset
        : ""
  );
  const [serialNumber, setSerialNumber] = useState(
    typeof attrs.serialNumber === "string" ? attrs.serialNumber : ""
  );
  const [setCode, setSetCode] = useState(
    typeof attrs.setCode === "string" ? attrs.setCode : ""
  );
  const [externalId, setExternalId] = useState(
    typeof attrs.externalId === "string" ? attrs.externalId : ""
  );
  const [language] = useState(
    typeof attrs.language === "string" ? attrs.language : ""
  );
  const [isRookie, setIsRookie] = useState(
    Boolean(attrs.isRookie ?? initialDraft?.isRookie)
  );
  const [gradeCompany, setGradeCompany] = useState(
    card?.gradeCompany ??
      (typeof attrs.gradeCompany === "string"
        ? attrs.gradeCompany
        : (initialDraft?.gradeCompany ?? ""))
  );
  const [gradeValue, setGradeValue] = useState(
    card?.gradeValue ??
      (typeof attrs.gradeValue === "string" ? attrs.gradeValue : (initialDraft?.gradeValue ?? ""))
  );
  const [certNumber] = useState(
    card?.certNumber ??
      (typeof attrs.certNumber === "string" ? attrs.certNumber : (initialDraft?.certNumber ?? ""))
  );
  const [imageUrl, setImageUrl] = useState(
    card?.imageUrl || (typeof attrs.imageUrl === "string" ? attrs.imageUrl : "")
  );
  const [buyThesis, setBuyThesis] = useState<string>(
    card?.buyThesis ?? (typeof attrs.buyThesis === "string" ? attrs.buyThesis : "")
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
    player: typeof attrs.player === "string" ? attrs.player : (initialDraft?.player ?? ""),
    team: typeof attrs.team === "string" ? attrs.team : (initialDraft?.team ?? ""),
    parallel: typeof attrs.parallel === "string" ? attrs.parallel : (initialDraft?.parallel ?? ""),
    variation:
      typeof attrs.variation === "string"
        ? attrs.variation
        : typeof attrs.subset === "string"
          ? attrs.subset
          : "",
    serialNumber: typeof attrs.serialNumber === "string" ? attrs.serialNumber : "",
    isRookie: Boolean(attrs.isRookie ?? initialDraft?.isRookie),
    gradeCompany:
      card?.gradeCompany ??
      (typeof attrs.gradeCompany === "string"
        ? attrs.gradeCompany
        : (initialDraft?.gradeCompany ?? "")),
    gradeValue:
      card?.gradeValue ??
      (typeof attrs.gradeValue === "string" ? attrs.gradeValue : (initialDraft?.gradeValue ?? "")),
    imageUrl: card?.imageUrl || (typeof attrs.imageUrl === "string" ? attrs.imageUrl : ""),
    buyThesis: card?.buyThesis ?? (typeof attrs.buyThesis === "string" ? attrs.buyThesis : ""),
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
    variation !== initialSnapshot.variation ||
    serialNumber !== initialSnapshot.serialNumber ||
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
    if (q.length < 2 || !showSetSuggestions) return;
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
    if (!showCardSuggestions || (q.length < 2 && !selectedSetId && numQ.length === 0)) return;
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
    if (item.setCode) setSetCode(item.setCode);
    if (item.externalId) setExternalId(item.externalId);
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
      const data = (await res.json()) as Partial<DisambiguateCardResponse> & {
        error?: string;
      };
      if (!res.ok) {
        setPriceLookupError(data.error || "Web identification failed");
        return;
      }
      if (!data.configured) {
        setPriceLookupError(
          "Configure a SearXNG URL in Configuration → Pricing to enable web lookup."
        );
        return;
      }
      if (data.rateLimited) {
        const waitSec = data.retryAfterSeconds ?? 30;
        setPriceLookupError(`SearXNG rate-limited — try again in ${waitSec}s.`);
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
        gradeCompany: gradeCompany.trim() || null,
        gradeValue: gradeValue.trim() || null,
        certNumber: certNumber.trim() || null,
        attributes: {
          finish,
          parallel: parallel.trim(),
          gradeCompany: gradeCompany.trim(),
          gradeValue: gradeValue.trim(),
          certNumber: certNumber.trim(),
        },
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
        language,
        setCode,
        externalId,
        player,
        team,
        parallel,
        variation,
        serialNumber,
        isRookie,
        gradeCompany,
        gradeValue,
        certNumber,
        imageUrl,
        buyThesis: buyThesis as BuyThesis | "",
      });

      const costBasisCents = tryParseDollarsToCents(costBasis);
      const marketValueCents = tryParseDollarsToCents(marketValue);
      if (costBasisCents === null || marketValueCents === null) {
        throw new Error("Enter valid dollar amounts for cost basis and market value (e.g. 12.50).");
      }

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
        costBasisCents,
        costBasisSource,
        marketValueCents,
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

      if (fromScanner && !card) {
        setShowPostScanSaved(true);
      } else {
        onSaved();
      }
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
      const parsedCostCents = tryParseDollarsToCents(costBasis);
      const parsedMarketCents = tryParseDollarsToCents(marketValue);
      if (parsedCostCents === null || parsedMarketCents === null) {
        throw new Error("Enter valid dollar amounts for cost basis and market value.");
      }
      const weightedCostBasisCents = computeWeightedUnitCostCents(
        duplicateMatch.costBasisCents,
        duplicateMatch.quantity,
        parsedCostCents,
        addQty
      );
      const nextCostBasisSource =
        duplicateMatch.costBasisSource === "unknown" && costBasisSource !== "unknown"
          ? costBasisSource
          : duplicateMatch.costBasisSource;
      const nextMarketValueCents =
        parsedMarketCents > 0 ? parsedMarketCents : duplicateMatch.marketValueCents;
      const res = await fetch(`/api/cards/${duplicateMatch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: duplicateMatch.quantity + addQty,
          costBasisCents: weightedCostBasisCents,
          costBasisSource: nextCostBasisSource,
          marketValueCents: nextMarketValueCents,
        }),
      });
      if (!res.ok) throw new Error("Failed to merge duplicate card");
      setDuplicateMatch(null);
      if (fromScanner && !card) {
        setShowPostScanSaved(true);
      } else {
        onSaved();
      }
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
    const salePriceCents = tryParseDollarsToCents(salePriceInput);
    const feesCents = tryParseDollarsToCents(saleFeesInput);
    if (salePriceCents === null || feesCents === null) {
      setSaleError("Enter valid dollar amounts for sale price and fees (e.g. 25.00).");
      return;
    }

    const sellBody: z.input<typeof sellCardSchema> = {
      quantity: qtyToSell,
      salePriceCents,
      feesCents,
      shippingCents: 0,
      platform: salePlatformInput.trim(),
      notes: notes.trim(),
    };

    setSaving(true);
    try {
      const res = await fetch(`/api/cards/${card.id}/sell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sellBody),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to record card sale");
      }
      setShowSaleDialog(false);
      if (fromScanner && !card) {
        setShowPostScanSaved(true);
      } else {
        onSaved();
      }
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Failed to record card sale");
    } finally {
      setSaving(false);
    }
  }

  return {
    category,
    setCategory,
    cardName,
    setCardName,
    setName,
    setSetName,
    cardNumber,
    setCardNumber,
    year,
    setYear,
    condition,
    setCondition,
    status,
    setStatus,
    quantity,
    setQuantity,
    costBasis,
    setCostBasis,
    costBasisSource,
    setCostBasisSource,
    marketValue,
    setMarketValue,
    priceLocked,
    setPriceLocked,
    collectionId,
    setCollectionId,
    notes,
    setNotes,
    finish,
    setFinish,
    player,
    setPlayer,
    team,
    setTeam,
    parallel,
    setParallel,
    variation,
    setVariation,
    serialNumber,
    setSerialNumber,
    setSetCode,
    isRookie,
    setIsRookie,
    gradeCompany,
    setGradeCompany,
    gradeValue,
    setGradeValue,
    buyThesis,
    setBuyThesis,
    saving,
    error,
    setError,
    duplicateMatch,
    setDuplicateMatch,
    showDiscardConfirm,
    setShowDiscardConfirm,
    showSaleDialog,
    setShowSaleDialog,
    salePriceInput,
    setSalePriceInput,
    saleQtyInput,
    setSaleQtyInput,
    salePlatformInput,
    setSalePlatformInput,
    saleFeesInput,
    setSaleFeesInput,
    saleError,
    showPostScanSaved,
    setShowPostScanSaved,
    hasUnsavedChanges,
    requestClose,
    setSelectedSetId,
    setSuggestions,
    showSetSuggestions,
    setShowSetSuggestions,
    localCardSuggestions,
    showCardSuggestions,
    setShowCardSuggestions,
    applyLocalCatalogCard,
    lookingUpPrice,
    identifyMatch,
    priceLookupError,
    handlePriceLookup,
    applyCatalogMatch,
    handleMergeDuplicate,
    handleSubmit,
    handleConfirmSale,
  };
}
