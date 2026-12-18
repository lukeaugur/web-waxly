"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Camera,
  DollarSign,
  ExternalLink,
  ImageOff,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import type { CardRow, PriceSnapshotRow } from "@/db/schema";
import { buildCertVerifyUrl } from "@/lib/certLookup";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import type { ImageCandidate } from "@/lib/images/resolver";
import { evaluateCardRisk } from "@/lib/intelligence";
import { formatCents, parseDollarsToCents } from "@/lib/portfolio";
import { computeAskSpreadPercent } from "@/lib/pricing/normalize";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import {
  BUY_THESIS_LABELS,
  CARD_STATUS_LABELS,
  parseCardAttributes,
  type BuyThesis,
} from "@/lib/cardConstants";
import { CardImagePickerPanel } from "./cards/CardImagePickerPanel";
import { CardPriceSparkline } from "./cards/CardPriceSparkline";
import { CardSaleForm } from "./cards/CardSaleForm";
import { GradingEvCalculator } from "./cards/GradingEvCalculator";

interface CardDetailDrawerProps {
  card: CardRow;
  collectionName?: string | null;
  onClose: () => void;
  onEdit: (card: CardRow) => void;
  onCardUpdated: (card: CardRow) => void;
  onCardSold?: () => void;
}

export function CardDetailDrawer({
  card,
  collectionName,
  onClose,
  onEdit,
  onCardUpdated,
  onCardSold,
}: CardDetailDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fetchedCard, setFetchedCard] = useState<CardRow | null>(null);
  const currentCard = fetchedCard && fetchedCard.id === card.id ? fetchedCard : card;
  const [snapshots, setSnapshots] = useState<PriceSnapshotRow[]>([]);
  const [loadedCardId, setLoadedCardId] = useState<string | null>(null);
  const loadingSnapshots = loadedCardId !== card.id;
  const [syncing, setSyncing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [loadingImages, setLoadingImages] = useState(false);
  const [savingExternalImage, setSavingExternalImage] = useState(false);
  const [imageCandidates, setImageCandidates] = useState<ImageCandidate[]>([]);
  const [tier2Configured, setTier2Configured] = useState(false);
  const [imagePickerError, setImagePickerError] = useState<string | null>(null);
  const [showSellForm, setShowSellForm] = useState(false);
  const [showGradingEv, setShowGradingEv] = useState(false);
  const [sellQty, setSellQty] = useState("1");
  const [sellPrice, setSellPrice] = useState((card.marketValueCents / 100).toFixed(2));
  const [sellFees, setSellFees] = useState("0.00");
  const [sellShipping, setSellShipping] = useState("0.00");
  const [sellPlatform, setSellPlatform] = useState("eBay");
  const [sellNotes, setSellNotes] = useState("");
  const [selling, setSelling] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();
    fetch(`/api/cards/${encodeURIComponent(card.id)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { card?: CardRow; snapshots?: PriceSnapshotRow[] } | null) => {
        if (ignore || !data) return;
        if (data.card) setFetchedCard(data.card);
        if (Array.isArray(data.snapshots)) setSnapshots(data.snapshots);
      })
      .catch(() => {
        // Ignore transient or aborted fetch errors in drawer
      })
      .finally(() => {
        if (!ignore) setLoadedCardId(card.id);
      });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [card.id]);

  const attrs = useMemo(
    () => parseCardAttributes(currentCard.attributes),
    [currentCard.attributes]
  );

  const imageUrl = typeof attrs.imageUrl === "string" ? attrs.imageUrl : null;
  const imageReviewNeeded = Boolean(attrs.imageReviewNeeded);
  const imageBestConfidence =
    typeof attrs.imageBestConfidence === "number" ? attrs.imageBestConfidence : null;
  const isLocalPhoto = Boolean(imageUrl && imageUrl.includes("/photo"));
  const certNumber = typeof attrs.certNumber === "string" ? attrs.certNumber : null;
  const gradeCompany = typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null;
  const gradeValue = typeof attrs.gradeValue === "string" ? attrs.gradeValue : null;

  const totalMarket = currentCard.marketValueCents * Math.max(0, currentCard.quantity);
  const totalCost = currentCard.costBasisCents * Math.max(0, currentCard.quantity);
  const gainLoss = totalMarket - totalCost;
  const gainPositive = gainLoss >= 0;

  const riskAlert = evaluateCardRisk({
    category: currentCard.category,
    year: currentCard.year,
    condition: currentCard.condition,
    marketValueCents: currentCard.marketValueCents,
  });
  const liquidityTier =
    typeof attrs.liquidityTier === "string" ? attrs.liquidityTier : null;
  const buyThesis =
    typeof attrs.buyThesis === "string" ? (attrs.buyThesis as BuyThesis) : null;

  const syncDisplay = getPriceSyncDisplay(
    currentCard.lastPriceSyncAt,
    currentCard.lastPriceSyncStatus
  );

  const compsUrl = getEbaySoldUrl(
    buildCardCompQuery({
      category: currentCard.category,
      name: currentCard.name,
      setName: currentCard.setName,
      cardNumber: currentCard.cardNumber,
      year: currentCard.year,
      attributes: attrs,
    })
  );

  async function handleResync() {
    setSyncing(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/sync`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Price sync failed");
      const data = (await res.json()) as {
        status: "updated" | "no_data" | "error";
        card?: CardRow;
        snapshots?: PriceSnapshotRow[];
      };
      if (data.card) {
        setFetchedCard(data.card);
        onCardUpdated(data.card);
      }
      if (Array.isArray(data.snapshots)) {
        setSnapshots(data.snapshots);
      }
      setActionMessage(
        data.status === "updated"
          ? "Market value synced and snapshot recorded."
          : data.status === "no_data"
            ? "No pricing data found for this card."
            : "Price sync encountered an error."
      );
    } catch {
      setActionMessage("Failed to sync card price.");
    } finally {
      setSyncing(false);
    }
  }

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setActionMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/photo`, {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { card?: CardRow; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Photo upload failed");
      }
      if (data.card) {
        setFetchedCard(data.card);
        onCardUpdated(data.card);
      }
      setActionMessage("Card photo saved.");
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemovePhoto() {
    setUploadingPhoto(true);
    setActionMessage(null);
    try {
      const res = isLocalPhoto
        ? await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/photo`, {
            method: "DELETE",
          })
        : await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/image`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageUrl: null }),
          });
      const data = (await res.json()) as { card?: CardRow };
      if (res.ok && data.card) {
        setFetchedCard(data.card);
        onCardUpdated(data.card);
        setActionMessage(isLocalPhoto ? "Local photo removed." : "Card artwork cleared.");
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleFindImages(includeTier2 = false) {
    setShowImagePicker(true);
    setLoadingImages(true);
    setImagePickerError(null);
    try {
      const qs = includeTier2 ? "?tier2=1" : "";
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/image${qs}`);
      const data = (await res.json()) as {
        candidates?: ImageCandidate[];
        tier2Configured?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to search card artwork.");
      }
      setImageCandidates(Array.isArray(data.candidates) ? data.candidates : []);
      setTier2Configured(Boolean(data.tier2Configured));
    } catch (err) {
      setImagePickerError(err instanceof Error ? err.message : "Failed to search card artwork.");
    } finally {
      setLoadingImages(false);
    }
  }

  async function handleSelectExternalImage(selectedUrl: string) {
    setSavingExternalImage(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/image`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: selectedUrl }),
      });
      const data = (await res.json()) as { card?: CardRow; error?: string };
      if (!res.ok || !data.card) {
        throw new Error(data.error || "Failed to save card artwork.");
      }
      setFetchedCard(data.card);
      onCardUpdated(data.card);
      setShowImagePicker(false);
      setActionMessage("Card artwork updated.");
    } catch (err) {
      setImagePickerError(err instanceof Error ? err.message : "Failed to save card artwork.");
    } finally {
      setSavingExternalImage(false);
    }
  }

  async function handleLogSale(e: React.FormEvent) {
    e.preventDefault();
    setSelling(true);
    setActionMessage(null);
    try {
      const qty = Math.max(1, Number(sellQty) || 1);
      const salePriceCents = parseDollarsToCents(sellPrice);
      const feesCents = parseDollarsToCents(sellFees);
      const shippingCents = parseDollarsToCents(sellShipping);
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/sell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: qty,
          salePriceCents,
          feesCents,
          shippingCents,
          platform: sellPlatform.trim(),
          notes: sellNotes.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        remainingQuantity?: number;
        archived?: boolean;
        deleted?: boolean;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to log sale");
      }
      setShowSellForm(false);
      if (data.deleted || data.archived) {
        onCardSold?.();
        onClose();
      } else {
        const updated = {
          ...currentCard,
          quantity: data.remainingQuantity ?? currentCard.quantity - qty,
        };
        setFetchedCard(updated);
        onCardUpdated(updated);
        onCardSold?.();
        setActionMessage(`Logged sale of ${qty}.`);
      }
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Failed to log sale");
    } finally {
      setSelling(false);
    }
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        size="2xl"
        showCloseButton={false}
        aria-label={`Card details for ${currentCard.name}`}
        className="flex h-full w-full flex-col gap-0 overflow-y-auto overscroll-contain bg-background p-6"
      >
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium uppercase text-amber-700 dark:text-amber-300">
                {currentCard.category}
              </span>
              <span className="rounded-md border border-border bg-card px-2 py-0.5 text-xs text-foreground/90">
                {currentCard.condition}
                {gradeCompany && gradeValue ? ` · ${gradeCompany} ${gradeValue}` : ""}
              </span>
              <span className="rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                {CARD_STATUS_LABELS[currentCard.status] ?? "Vaulted"}
              </span>
              {riskAlert && (
                <span
                  title={riskAlert.detail}
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                    riskAlert.level === "amber"
                      ? "border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-300"
                      : riskAlert.level === "emerald"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-input bg-card text-muted-foreground"
                  }`}
                >
                  {riskAlert.label}
                </span>
              )}
              {liquidityTier && (
                <span className="rounded-md border border-input bg-card px-2 py-0.5 text-xs capitalize text-foreground/90">
                  {liquidityTier}
                </span>
              )}
              {buyThesis && (
                <span className="rounded-md border border-input bg-card px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
                  {BUY_THESIS_LABELS[buyThesis] ?? buyThesis}
                </span>
              )}
              {collectionName && (
                <span className="rounded-md border border-border bg-card px-2 py-0.5 text-xs text-muted-foreground">
                  {collectionName}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-foreground">{currentCard.name}</h2>
            <p className="text-sm text-muted-foreground">
              {currentCard.setName || "Unlisted set"}
              {currentCard.cardNumber ? ` #${currentCard.cardNumber}` : ""}
              {currentCard.year ? ` (${currentCard.year})` : ""}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onClose}
            aria-label="Close card details"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Artwork & Local Photo */}
        <div className="mb-5 flex items-center gap-4 rounded-2xl border border-border bg-card p-3">
          <div className="flex aspect-[5/7] w-26 shrink-0 items-center justify-center overflow-hidden rounded-md bg-background outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt={currentCard.name}
                width={240}
                height={336}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                <ImageOff className="h-6 w-6" />
                <span className="text-[10px]">No Artwork</span>
              </div>
            )}
          </div>

          <div className="flex flex-1 flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Card Visual
            </p>
            <p className="text-xs text-muted-foreground">
              Find external card art across catalogs or upload an opt-in local photo.
            </p>
            {!imageUrl && imageReviewNeeded && (
              <p
                role="status"
                className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300"
              >
                No automatic match reached 90% confidence
                {imageBestConfidence !== null && imageBestConfidence > 0
                  ? ` (best: ${imageBestConfidence}%)`
                  : ""}
                . Please use <strong>Find Image</strong> or <strong>Upload Photo</strong> to
                select the correct artwork.
              </p>
            )}
            <div className="mt-1 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loadingImages || savingExternalImage}
                onClick={() => void handleFindImages(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300 disabled:opacity-50"
              >
                <Search className="h-3.5 w-3.5" />
                Find Image
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoSelected}
                className="hidden"
                aria-label="Upload card photo"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300 disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
                {uploadingPhoto ? "Uploading..." : imageUrl ? "Replace Photo" : "Upload Photo"}
              </button>
              {imageUrl && (
                <button
                  type="button"
                  disabled={uploadingPhoto || savingExternalImage}
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-rose-400 transition hover:border-rose-500/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        {showImagePicker && (
          <CardImagePickerPanel
            loading={loadingImages}
            saving={savingExternalImage}
            candidates={imageCandidates}
            tier2Configured={tier2Configured}
            error={imagePickerError}
            onSelect={(url) => void handleSelectExternalImage(url)}
            onRetryWithTier2={() => void handleFindImages(true)}
            onClose={() => setShowImagePicker(false)}
          />
        )}

        {/* Valuation & Sync Status */}
        <div className="mb-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Sold Value (Qty {currentCard.quantity})</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatCents(totalMarket)}
            </p>
            <p className="text-xs tabular-nums text-muted-foreground">
              {formatCents(currentCard.marketValueCents)} ea
            </p>
            {currentCard.listedPriceCents > 0 && (
              <p className="mt-1 text-[11px] tabular-nums text-amber-700 dark:text-amber-300">
                Listed: {formatCents(currentCard.listedPriceCents)}
                {(() => {
                  const spread = computeAskSpreadPercent(
                    currentCard.marketValueCents,
                    currentCard.listedPriceCents
                  );
                  return spread !== null ? ` (${spread >= 0 ? "+" : ""}${spread}%)` : "";
                })()}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              Unrealized P&amp;L
              {gainPositive ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
              )}
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                gainPositive ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {gainPositive ? "+" : ""}
              {formatCents(gainLoss)}
            </p>
            <p className="text-xs tabular-nums text-muted-foreground">
              Cost: {formatCents(totalCost)}
              {currentCard.costBasisSource === "pulled"
                ? " (Pack Pull)"
                : currentCard.costBasisSource === "estimated"
                  ? " (Est.)"
                  : currentCard.costBasisSource === "unknown"
                    ? " (Unknown)"
                    : ""}
            </p>
          </div>
        </div>

        {/* Sync Status & Slab Cert */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                syncDisplay.tone === "emerald"
                  ? "bg-emerald-400"
                  : syncDisplay.tone === "amber"
                    ? "bg-amber-400"
                    : syncDisplay.tone === "rose"
                      ? "bg-rose-400"
                      : "bg-muted-foreground"
              }`}
            />
            <span className="text-foreground/90" title={syncDisplay.detailText}>
              {syncDisplay.shortLabel}
            </span>
            {currentCard.priceLocked ? (
              <span className="rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Locked
              </span>
            ) : currentCard.priceConfidence === "high" ? (
              <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                High Confidence
              </span>
            ) : currentCard.priceConfidence === "medium" ? (
              <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Medium ({Math.min(4, Math.max(2, currentCard.priceSampleCount))}/5)
              </span>
            ) : currentCard.priceConfidence === "low" ? (
              <span className="rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                Low ({Math.max(1, currentCard.priceSampleCount)}/5)
              </span>
            ) : null}
          </div>
          {certNumber && (
            <a
              href={buildCertVerifyUrl(certNumber, gradeCompany ?? undefined)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Verify Cert #{certNumber}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <CardPriceSparkline
          marketValueCents={currentCard.marketValueCents}
          snapshots={snapshots}
          loadingSnapshots={loadingSnapshots}
        />

        {currentCard.notes && (
          <div className="mb-5 rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Notes</p>
            <p className="mt-1 text-sm text-foreground/90">{currentCard.notes}</p>
          </div>
        )}

        {actionMessage && (
          <p className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            {actionMessage}
          </p>
        )}

        {showGradingEv && (
          <GradingEvCalculator
            cardId={currentCard.id}
            cardName={currentCard.name}
            setName={currentCard.setName}
            cardNumber={currentCard.cardNumber}
            year={currentCard.year}
            category={currentCard.category}
            condition={currentCard.condition}
            rawMarketValueCents={currentCard.marketValueCents}
            attributes={attrs}
          />
        )}

        {showSellForm && (
          <CardSaleForm
            maxQuantity={currentCard.quantity}
            sellQty={sellQty}
            sellPrice={sellPrice}
            sellFees={sellFees}
            sellShipping={sellShipping}
            sellPlatform={sellPlatform}
            sellNotes={sellNotes}
            selling={selling}
            onQtyChange={setSellQty}
            onPriceChange={setSellPrice}
            onFeesChange={setSellFees}
            onShippingChange={setSellShipping}
            onPlatformChange={setSellPlatform}
            onNotesChange={setSellNotes}
            onCancel={() => setShowSellForm(false)}
            onSubmit={handleLogSale}
          />
        )}

        {/* Quick Actions */}
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <a
            href={compsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonVariants({ variant: "outline", size: "lg" })} flex-1 text-xs`}
          >
            eBay Comps
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={syncing}
            onClick={handleResync}
            className="flex-1 border-amber-400/40 text-xs text-amber-700 hover:border-amber-400 dark:text-amber-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Re-Sync Price"}
          </Button>
          {currentCard.condition !== "GRADED" && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              aria-pressed={showGradingEv}
              onClick={() => setShowGradingEv((prev) => !prev)}
              className="flex-1 border-amber-400/40 text-xs text-amber-700 hover:border-amber-400 dark:text-amber-300"
            >
              <Award className="h-3.5 w-3.5" />
              Grade EV
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => setShowSellForm((prev) => !prev)}
            className="flex-1 border-emerald-500/40 text-xs text-emerald-700 hover:border-emerald-400 dark:text-emerald-300"
          >
            <DollarSign className="h-3.5 w-3.5" />
            Log Sale
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={() => onEdit(currentCard)}
            className="flex-1 text-xs font-semibold"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Card
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
