"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  DollarSign,
  ExternalLink,
  Pencil,
  RefreshCw,
  ShieldCheck,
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
import { formatCents } from "@/lib/portfolio";
import { computeAskSpreadPercent } from "@/lib/pricing/normalize";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import {
  BUY_THESIS_LABELS,
  CARD_STATUS_LABELS,
  parseCardAttributes,
  type BuyThesis,
} from "@/lib/cardConstants";
import { CardPriceSparkline } from "./cards/CardPriceSparkline";
import { CardSalesSection } from "./cards/CardSalesSection";
import { CardVisualSection } from "./cards/CardVisualSection";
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

  const imageUrl =
    currentCard.imageUrl || (typeof attrs.imageUrl === "string" ? attrs.imageUrl : null);
  const imageReviewNeeded = Boolean(attrs.imageReviewNeeded);
  const imageBestConfidence =
    typeof attrs.imageBestConfidence === "number" ? attrs.imageBestConfidence : null;
  const certNumber = typeof attrs.certNumber === "string" ? attrs.certNumber : null;
  const gradeCompany = typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null;
  const gradeValue = typeof attrs.gradeValue === "string" ? attrs.gradeValue : null;

  const totalMarket = currentCard.marketValueCents * Math.max(0, currentCard.quantity);
  const totalCost = currentCard.costBasisCents * Math.max(0, currentCard.quantity);
  const hasKnownCost =
    currentCard.costBasisSource !== "unknown" || currentCard.costBasisCents > 0;
  const unitGainLoss = currentCard.marketValueCents - currentCard.costBasisCents;
  const gainLoss = totalMarket - totalCost;
  const gainPositive = unitGainLoss >= 0;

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
        <div className="mb-4 flex items-start justify-between gap-3">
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

        <CardVisualSection
          cardName={currentCard.name}
          imageUrl={imageUrl}
          imageReviewNeeded={imageReviewNeeded}
          imageBestConfidence={imageBestConfidence}
          loadingImages={loadingImages}
          savingExternalImage={savingExternalImage}
          uploadingPhoto={uploadingPhoto}
          showImagePicker={showImagePicker}
          imageCandidates={imageCandidates}
          tier2Configured={tier2Configured}
          imagePickerError={imagePickerError}
          fileInputRef={fileInputRef}
          onFindImages={(tier2) => void handleFindImages(tier2)}
          onPhotoSelected={(e) => void handlePhotoSelected(e)}
          onSelectExternalImage={(url) => void handleSelectExternalImage(url)}
          onCloseImagePicker={() => setShowImagePicker(false)}
          metricsContent={
            <>
              {/* Valuation */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-border/80 bg-background/60 p-3">
                  <p className="text-xs text-muted-foreground">
                    Market Value{currentCard.quantity > 1 ? ` (×${currentCard.quantity})` : ""}
                  </p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
                    {formatCents(currentCard.marketValueCents)}
                  </p>
                  {currentCard.quantity > 1 && (
                    <p className="text-xs tabular-nums text-muted-foreground">
                      Total: {formatCents(totalMarket)}
                    </p>
                  )}
                  {currentCard.listedPriceCents > 0 && (
                    <p className="mt-0.5 text-[11px] tabular-nums text-amber-700 dark:text-amber-300">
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
                <div className="rounded-xl border border-border/80 bg-background/60 p-3">
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    Unrealized P&amp;L
                    {hasKnownCost &&
                      (gainPositive ? (
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                      ))}
                  </p>
                  {hasKnownCost ? (
                    <>
                      <p
                        className={`mt-0.5 text-lg font-bold tabular-nums ${
                          gainPositive ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {gainPositive ? "+" : ""}
                        {formatCents(unitGainLoss)}
                      </p>
                      {currentCard.quantity > 1 && (
                        <p className="text-xs tabular-nums text-muted-foreground">
                          Total: {gainLoss >= 0 ? "+" : ""}
                          {formatCents(gainLoss)}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-muted-foreground">
                      —
                    </p>
                  )}
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Cost: {hasKnownCost ? formatCents(currentCard.costBasisCents) : "Unknown"}
                    {currentCard.costBasisSource === "pulled"
                      ? " (Pack Pull)"
                      : currentCard.costBasisSource === "estimated"
                        ? " (Est.)"
                        : ""}
                  </p>
                </div>
              </div>

              {/* Sync Status & Slab Cert */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/60 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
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
            </>
          }
        />

        <CardPriceSparkline
          marketValueCents={currentCard.marketValueCents}
          snapshots={snapshots}
          loadingSnapshots={loadingSnapshots}
        />

        {currentCard.notes && (
          <div className="mb-4 rounded-xl border border-border bg-card p-3.5">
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
          <CardSalesSection
            card={currentCard}
            onCancel={() => setShowSellForm(false)}
            onError={(message) => setActionMessage(message)}
            onSaleLogged={({ remainingQuantity, archivedOrDeleted, message }) => {
              setShowSellForm(false);
              if (archivedOrDeleted) {
                onCardSold?.();
                onClose();
              } else {
                const updated = { ...currentCard, quantity: remainingQuantity };
                setFetchedCard(updated);
                if (onCardSold) {
                  onCardSold();
                } else {
                  onCardUpdated(updated);
                }
                if (message) setActionMessage(message);
              }
            }}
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
