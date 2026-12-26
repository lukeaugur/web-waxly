"use client";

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
import { Select } from "@/components/ui/select";
import type { CardRow, CollectionRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { formatCents, tryParseDollarsToCents } from "@/lib/portfolio";
import { computeAskSpreadPercent } from "@/lib/pricing/normalize";
import type { ScannedCardDraft } from "@/lib/scanner";
import {
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CATEGORIES,
  CONDITIONS,
  getCategoryLabel,
  type CardCategory,
  type CardCondition,
  type CardStatus,
} from "@/lib/cardConstants";
import { CatalogSearchBox } from "./CatalogSearchBox";
import { CardAttributesSection } from "./cards/CardAttributesSection";
import { CardPriceSyncBadge } from "./cards/CardPriceSyncBadge";
import { CardSetAndNameFields } from "./cards/CardSetAndNameFields";
import { PreGradeHintBanner } from "./cards/PreGradeHintBanner";
import { useCardForm } from "./cards/useCardForm";

interface AddEditCardModalProps {
  card: CardRow | null;
  initialDraft?: ScannedCardDraft | null;
  fromScanner?: boolean;
  collections: CollectionRow[];
  existingCards?: CardRow[];
  enableRemoteDuplicateCheck?: boolean;
  onClose: () => void;
  onSaved: () => void;
  onScanAnother?: () => void;
}

export function AddEditCardModal({
  card,
  initialDraft,
  fromScanner = false,
  collections,
  existingCards = [],
  enableRemoteDuplicateCheck = false,
  onClose,
  onSaved,
  onScanAnother,
}: AddEditCardModalProps) {
  const form = useCardForm({
    card,
    initialDraft,
    fromScanner,
    existingCards,
    enableRemoteDuplicateCheck,
    onClose,
    onSaved,
  });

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
            {form.hasUnsavedChanges && (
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
            onClick={form.requestClose}
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <form onSubmit={form.handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-4">
            {form.duplicateMatch && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                <p className="font-medium">
                  Matching card already in vault (Qty {form.duplicateMatch.quantity}). Merge
                  quantity (+{Math.max(1, Number(form.quantity) || 1)}) or add as a separate row?
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={form.saving}
                    onClick={() => void form.handleMergeDuplicate()}
                  >
                    Increment Quantity (+{Math.max(1, Number(form.quantity) || 1)})
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={form.saving}
                    onClick={() => form.setDuplicateMatch(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {form.error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
                {form.error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground/90">
                  Category
                </label>
                <Select
                  value={form.category}
                  onChange={(e) => form.setCategory(e.target.value as CardCategory)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c === "mtg" ? "Magic: The Gathering" : getCategoryLabel(c)}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground/90">
                  Collection / Binder
                </label>
                <Select
                  value={form.collectionId}
                  onChange={(e) => form.setCollectionId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <CatalogSearchBox
              key={form.category}
              category={form.category}
              finish={form.finish}
              onSelectMatch={form.applyCatalogMatch}
              onError={form.setError}
            />

            <CardSetAndNameFields
              category={form.category}
              cardName={form.cardName}
              onCardNameChange={form.setCardName}
              showCardSuggestions={form.showCardSuggestions}
              onShowCardSuggestionsChange={form.setShowCardSuggestions}
              localCardSuggestions={form.localCardSuggestions}
              onApplyLocalCard={form.applyLocalCatalogCard}
              setName={form.setName}
              onSetNameChange={form.setSetName}
              onClearSelectedSet={() => form.setSelectedSetId(null)}
              showSetSuggestions={form.showSetSuggestions}
              onShowSetSuggestionsChange={form.setShowSetSuggestions}
              setSuggestions={form.setSuggestions}
              onSelectSetSuggestion={(s) => {
                form.setSetName(s.name);
                form.setSelectedSetId(s.id);
                if (s.setCode) form.setSetCode(s.setCode);
                if (s.releaseYear && !form.year) form.setYear(String(s.releaseYear));
                form.setShowSetSuggestions(false);
                if (s.installed) form.setShowCardSuggestions(true);
              }}
              year={form.year}
              onYearChange={form.setYear}
            />

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground/90">Card #</label>
                <input
                  value={form.cardNumber}
                  onChange={(e) => form.setCardNumber(e.target.value)}
                  placeholder="107"
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground/90">
                  Condition
                </label>
                <Select
                  value={form.condition}
                  onChange={(e) => form.setCondition(e.target.value as CardCondition)}
                >
                  {CONDITIONS.map((cond) => (
                    <option key={cond} value={cond}>
                      {cond}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground/90">Status</label>
                <Select
                  value={form.status}
                  onChange={(e) => form.setStatus(e.target.value as CardStatus)}
                  aria-label="Status"
                >
                  {CARD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {CARD_STATUS_LABELS[st]}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground/90">Qty</label>
                <input
                  type="number"
                  min={1}
                  value={form.quantity}
                  onChange={(e) => form.setQuantity(e.target.value)}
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
                    {form.costBasisSource === "pulled"
                      ? "Pack Pull"
                      : form.costBasisSource === "estimated"
                        ? "Est. Sold"
                        : form.costBasisSource}
                  </span>
                </div>
                <input
                  value={form.costBasis}
                  onChange={(e) => {
                    const next = e.target.value;
                    form.setCostBasis(next);
                    const cents = tryParseDollarsToCents(next);
                    if (cents !== null) {
                      form.setCostBasisSource(cents > 0 ? "manual" : "unknown");
                    }
                  }}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      form.setCostBasis(form.marketValue || "0.00");
                      const cents = tryParseDollarsToCents(form.marketValue);
                      form.setCostBasisSource(cents !== null && cents > 0 ? "estimated" : "unknown");
                    }}
                    className="rounded border border-input bg-card px-2 py-0.5 text-[11px] font-medium text-foreground/85 hover:border-amber-400/50 hover:text-foreground"
                  >
                    Use Market Value
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      form.setCostBasis("0.00");
                      form.setCostBasisSource("pulled");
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
                  {form.cardName.trim() && (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void form.handlePriceLookup()}
                        disabled={form.lookingUpPrice}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-700 disabled:opacity-50 dark:text-emerald-300"
                      >
                        {form.lookingUpPrice ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <DollarSign className="h-3 w-3" />
                        )}
                        Lookup Price
                      </button>
                      <a
                        href={getEbaySoldUrl(
                          buildCardCompQuery({
                            category: form.category,
                            name: form.cardName,
                            setName: form.setName,
                            cardNumber: form.cardNumber,
                            year: form.year.trim() ? Number(form.year.trim()) : null,
                            attributes:
                              form.category === "mtg"
                                ? { finish: form.finish }
                                : {
                                    parallel: form.parallel,
                                    isRookie: form.isRookie,
                                    gradeCompany: form.gradeCompany,
                                    gradeValue: form.gradeValue,
                                  },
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
                  value={form.marketValue}
                  onChange={(e) => form.setMarketValue(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
                <label className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={form.priceLocked}
                    onChange={(e) => form.setPriceLocked(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
                  />
                  Lock manual price (skip auto-sync)
                </label>
                {card && card.listedPriceCents > 0 && (
                  <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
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

            {(form.priceLookupError || form.identifyMatch) && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
                {form.priceLookupError && (
                  <p className="text-muted-foreground">{form.priceLookupError}</p>
                )}
                {form.identifyMatch && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {form.identifyMatch.sourceTitle}
                      </p>
                      <p className="text-muted-foreground">
                        {[
                          form.identifyMatch.year ? String(form.identifyMatch.year) : "",
                          form.identifyMatch.setName ?? "",
                          form.identifyMatch.cardNumber
                            ? `#${form.identifyMatch.cardNumber}`
                            : "",
                          form.identifyMatch.estimatedCents
                            ? `Est. ${formatCents(form.identifyMatch.estimatedCents)}`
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
                        const match = form.identifyMatch;
                        if (!match) return;
                        if (match.year && !form.year.trim()) {
                          form.setYear(String(match.year));
                        }
                        if (match.setName && !form.setName.trim()) {
                          form.setSetName(match.setName);
                        }
                        if (match.cardNumber && !form.cardNumber.trim()) {
                          form.setCardNumber(match.cardNumber);
                        }
                        if (match.estimatedCents) {
                          form.setMarketValue((match.estimatedCents / 100).toFixed(2));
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
              category={form.category}
              buyThesis={form.buyThesis}
              onBuyThesisChange={form.setBuyThesis}
              finish={form.finish}
              onFinishChange={form.setFinish}
              player={form.player}
              onPlayerChange={form.setPlayer}
              team={form.team}
              onTeamChange={form.setTeam}
              parallel={form.parallel}
              onParallelChange={form.setParallel}
              variation={form.variation}
              onVariationChange={form.setVariation}
              serialNumber={form.serialNumber}
              onSerialNumberChange={form.setSerialNumber}
              isRookie={form.isRookie}
              onIsRookieChange={form.setIsRookie}
              gradeCompany={form.gradeCompany}
              onGradeCompanyChange={form.setGradeCompany}
              gradeValue={form.gradeValue}
              onGradeValueChange={form.setGradeValue}
            />

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Notes</label>
              <Textarea
                rows={2}
                value={form.notes}
                onChange={(e) => form.setNotes(e.target.value)}
                className="min-h-14 max-h-40 bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="flex shrink-0 justify-end gap-3 border-t border-border bg-card px-6 py-4">
            <Button type="button" variant="outline" size="lg" onClick={form.requestClose}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={form.saving}>
              {form.saving ? "Saving..." : card ? "Save Changes" : "Add Card"}
            </Button>
          </div>
        </form>
      </div>

      <Dialog open={form.showDiscardConfirm} onOpenChange={form.setShowDiscardConfirm}>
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
              onClick={() => form.setShowDiscardConfirm(false)}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                form.setShowDiscardConfirm(false);
                onClose();
              }}
            >
              Discard changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={form.showPostScanSaved} onOpenChange={() => {}}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Card added to your collection</DialogTitle>
            <DialogDescription>
              <strong>{form.cardName || "Your scanned card"}</strong> has been saved. Would you
              like to scan another card or finish?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                form.setShowPostScanSaved(false);
                onSaved();
              }}
            >
              Done
            </Button>
            <Button
              type="button"
              onClick={() => {
                form.setShowPostScanSaved(false);
                if (onScanAnother) {
                  onScanAnother();
                } else {
                  onSaved();
                }
              }}
            >
              Scan Another Card
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={form.showSaleDialog} onOpenChange={form.setShowSaleDialog}>
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <form onSubmit={form.handleConfirmSale}>
            <DialogHeader>
              <DialogTitle>Record Card Sale</DialogTitle>
              <DialogDescription>
                Enter the sale price for <strong>{form.cardName || card?.name}</strong>. It will be
                logged in Transactions and archived from your active Collection.
              </DialogDescription>
            </DialogHeader>

            {form.saleError && (
              <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {form.saleError}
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
                  value={form.salePriceInput}
                  onChange={(e) => form.setSalePriceInput(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm tabular-nums text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  value={form.saleQtyInput}
                  onChange={(e) => form.setSaleQtyInput(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm tabular-nums text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  value={form.salePlatformInput}
                  onChange={(e) => form.setSalePlatformInput(e.target.value)}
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
                  value={form.saleFeesInput}
                  onChange={(e) => form.setSaleFeesInput(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm tabular-nums text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={form.saving}
                onClick={() => form.setShowSaleDialog(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={form.saving}>
                {form.saving ? "Recording..." : "Confirm Sale"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
