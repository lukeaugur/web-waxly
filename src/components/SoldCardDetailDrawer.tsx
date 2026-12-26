"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  ImageOff,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import type { CardRow, PriceSnapshotRow, SaleRow } from "@/db/schema";
import {
  BUY_THESIS_LABELS,
  getCategoryLabel,
  parseCardAttributes,
  type BuyThesis,
} from "@/lib/cardConstants";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { formatCents } from "@/lib/portfolio";
import { CardPriceSparkline } from "./cards/CardPriceSparkline";

interface SoldCardDetailDrawerProps {
  sale: SaleRow;
  onClose: () => void;
  onUndoSale: (saleId: string) => Promise<void>;
}

export function SoldCardDetailDrawer({
  sale,
  onClose,
  onUndoSale,
}: SoldCardDetailDrawerProps) {
  const [card, setCard] = useState<CardRow | null>(null);
  const [snapshots, setSnapshots] = useState<PriceSnapshotRow[]>([]);
  const [loadingCard, setLoadingCard] = useState(Boolean(sale.cardId));
  const [undoing, setUndoing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (ignore) return;
      setCard(null);
      setSnapshots([]);
      setErrorMessage(null);
      setLoadingCard(Boolean(sale.cardId));
    });
    if (!sale.cardId) {
      return () => {
        ignore = true;
      };
    }
    fetch(`/api/cards/${encodeURIComponent(sale.cardId)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { card?: CardRow; snapshots?: PriceSnapshotRow[] } | null) => {
        if (ignore || !data) return;
        if (data.card) setCard(data.card);
        if (Array.isArray(data.snapshots)) setSnapshots(data.snapshots);
      })
      .catch(() => {
        // Ignore transient or aborted fetch errors (card may have been hard-deleted)
      })
      .finally(() => {
        if (!ignore) setLoadingCard(false);
      });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [sale.cardId]);

  const attrs = useMemo(
    () => (card ? parseCardAttributes(card.attributes) : {}),
    [card]
  );

  const imageUrl =
    card?.imageUrl || (typeof attrs.imageUrl === "string" ? attrs.imageUrl : null);
  const gradeCompany = typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null;
  const gradeValue = typeof attrs.gradeValue === "string" ? attrs.gradeValue : null;

  const grossProceeds = sale.salePriceCents * sale.quantity;
  const feesCents = sale.feesCents ?? 0;
  const shippingCents = sale.shippingCents ?? 0;
  const netProceeds = grossProceeds - feesCents - shippingCents;
  const totalCost = sale.costBasisCents * sale.quantity;
  const realizedPnl = netProceeds - totalCost;
  const pnlPositive = realizedPnl >= 0;

  const compsUrl = getEbaySoldUrl(
    buildCardCompQuery({
      category: sale.category,
      name: sale.cardName,
      setName: sale.setName,
      cardNumber: card?.cardNumber ?? "",
      year: card?.year ?? null,
      attributes: attrs,
    })
  );

  async function handleUndo() {
    setUndoing(true);
    setErrorMessage(null);
    try {
      await onUndoSale(sale.id);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to undo sale.");
    } finally {
      setUndoing(false);
    }
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        size="xl"
        showCloseButton={false}
        aria-label={`Sold card details for ${sale.cardName}`}
        className="flex h-full w-full flex-col gap-0 overflow-y-auto overscroll-contain bg-background p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300"
              >
                Sold
              </Badge>
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium uppercase text-amber-700 dark:text-amber-300">
                {getCategoryLabel(sale.category)}
              </span>
              {card?.condition && (
                <span className="rounded-md border border-border bg-card px-2 py-0.5 text-xs text-foreground/90">
                  {card.condition}
                  {gradeCompany && gradeValue ? ` · ${gradeCompany} ${gradeValue}` : ""}
                </span>
              )}
              {sale.buyThesis && (
                <span className="rounded-md border border-input bg-card px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
                  {BUY_THESIS_LABELS[sale.buyThesis as BuyThesis] ?? sale.buyThesis}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-foreground">{sale.cardName}</h2>
            <p className="text-sm text-muted-foreground">
              {sale.setName || "Unlisted set"}
              {card?.cardNumber ? ` #${card.cardNumber}` : ""}
              {card?.year ? ` (${card.year})` : ""}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onClose}
            aria-label="Close sold card details"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mb-5 flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:gap-5">
          <div className="flex aspect-[5/7] w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-background shadow-sm outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10 sm:w-36">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt={sale.cardName}
                width={288}
                height={403}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                <ImageOff className="h-7 w-7" />
                <span className="text-xs">No Artwork</span>
              </div>
            )}
          </div>

          <div className="grid flex-1 grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-muted-foreground">Sold Date</p>
              <p className="mt-0.5 font-medium text-foreground">
                {new Date(sale.soldAt).toLocaleDateString()}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Platform</p>
              <p className="mt-0.5 font-medium text-foreground">{sale.platform || "Direct Sale"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Quantity Sold</p>
              <p className="mt-0.5 font-medium tabular-nums text-foreground">{sale.quantity}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Price / Unit</p>
              <p className="mt-0.5 font-medium tabular-nums text-foreground">
                {formatCents(sale.salePriceCents)}
              </p>
            </div>
          </div>
        </div>

        <div className="mb-5 rounded-2xl border border-border bg-card p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Sale Receipt
          </p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Gross Proceeds</span>
              <span className="font-medium tabular-nums text-foreground">
                {formatCents(grossProceeds)}
              </span>
            </div>
            {feesCents > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Fees</span>
                <span className="tabular-nums text-rose-600 dark:text-rose-400">
                  -{formatCents(feesCents)}
                </span>
              </div>
            )}
            {shippingCents > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Shipping</span>
                <span className="tabular-nums text-rose-600 dark:text-rose-400">
                  -{formatCents(shippingCents)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Cost Basis</span>
              <span className="tabular-nums text-foreground">{formatCents(totalCost)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                Realized P&amp;L
                {pnlPositive ? (
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                )}
              </span>
              <span
                className={`text-base font-bold tabular-nums ${
                  pnlPositive
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {pnlPositive ? "+" : ""}
                {formatCents(realizedPnl)}
              </span>
            </div>
          </div>
        </div>

        {sale.cardId && (
          <CardPriceSparkline
            marketValueCents={card?.marketValueCents ?? sale.salePriceCents}
            snapshots={snapshots}
            loadingSnapshots={loadingCard}
          />
        )}

        {sale.notes && (
          <div className="mb-5 rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Sale Notes
            </p>
            <p className="mt-1 text-sm text-foreground/90">{sale.notes}</p>
          </div>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
          >
            {errorMessage}
          </p>
        )}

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
            disabled={undoing}
            onClick={() => void handleUndo()}
            className="flex-1 border-amber-400/40 text-xs text-amber-700 hover:border-amber-400 dark:text-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {undoing ? "Restoring…" : "Undo Sale"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
