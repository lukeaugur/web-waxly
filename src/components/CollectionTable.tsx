"use client";

import { memo, useState } from "react";
import Link from "next/link";
import { Bell, Check, ExternalLink, Image as ImageIcon, Pencil, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CardRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { formatCents } from "@/lib/portfolio";

function tryParseDollarsToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (cleaned === "") return 0;
  if (!/^\d*(?:\.\d{0,2})?$/.test(cleaned) || cleaned === ".") return null;
  const [dollars = "0", cents = ""] = cleaned.split(".");
  const parsed = Number(dollars || "0") * 100 + Number(cents.padEnd(2, "0"));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
import { computeAskSpreadPercent } from "@/lib/pricing/normalize";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import {
  CARD_STATUS_LABELS,
  CATEGORY_LABELS,
  parseCardAttributes,
} from "@/lib/cardConstants";

const CONDITION_BADGE_STYLES: Record<string, string> = {
  GRADED: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  NM: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  LP: "border-border bg-muted text-foreground",
  MP: "border-border bg-muted/60 text-muted-foreground",
  HP: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  DMG: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

function formatCardSubtitle(card: CardRow): string {
  const attrs = parseCardAttributes(card.attributes);
  const parts: string[] = [];
  if (typeof attrs.parallel === "string" && attrs.parallel) parts.push(attrs.parallel);
  if (attrs.isRookie) parts.push("RC");
  if (typeof attrs.gradeCompany === "string" && attrs.gradeCompany) {
    parts.push(`${attrs.gradeCompany} ${attrs.gradeValue ?? ""}`.trim());
  }
  if (typeof attrs.finish === "string" && attrs.finish !== "nonfoil") {
    parts.push(attrs.finish);
  }
  return parts.join(" • ");
}

export interface InlineCardPatch {
  quantity?: number;
  costBasisCents?: number;
}

interface CollectionTableProps {
  cards: CardRow[];
  selectedIds: Set<string>;
  onToggleSelectAll: (checked: boolean) => void;
  onToggleSelectCard: (cardId: string, checked: boolean) => void;
  collectionNamesById: Record<string, string>;
  onSelectCard: (card: CardRow) => void;
  onInlineSave: (card: CardRow, patch: InlineCardPatch) => Promise<void> | void;
  onEditCard: (card: CardRow) => void;
  onDeleteCard: (cardId: string) => void;
  alertCardIds?: Set<string>;
}

interface CollectionCardRowProps {
  card: CardRow;
  isSelected: boolean;
  hasAlert: boolean;
  collectionName: string | null;
  onToggleSelect: (cardId: string, checked: boolean) => void;
  onSelectCard: (card: CardRow) => void;
  onInlineSave: (card: CardRow, patch: InlineCardPatch) => Promise<void> | void;
  onEditCard: (card: CardRow) => void;
  onDeleteCard: (cardId: string) => void;
}

const SYNC_TONE_CLASSES: Record<string, string> = {
  emerald: "text-emerald-600 dark:text-emerald-400",
  amber: "text-amber-600 dark:text-amber-300",
  rose: "text-rose-600 dark:text-rose-400",
};

const CollectionCardRow = memo(function CollectionCardRow({
  card,
  isSelected,
  hasAlert,
  collectionName,
  onToggleSelect,
  onSelectCard,
  onInlineSave,
  onEditCard,
  onDeleteCard,
}: CollectionCardRowProps) {
  const [qtyDraft, setQtyDraft] = useState<string | null>(null);
  const [costDraft, setCostDraft] = useState<string | null>(null);
  const [costMode, setCostMode] = useState<"each" | "total">("each");
  const [savingInline, setSavingInline] = useState(false);

  const subtitle = formatCardSubtitle(card);
  const condStyle =
    CONDITION_BADGE_STYLES[card.condition] ?? "border-border bg-muted text-muted-foreground";
  const syncInfo = getPriceSyncDisplay(card.lastPriceSyncAt, card.lastPriceSyncStatus);
  const syncToneClass = SYNC_TONE_CLASSES[syncInfo.tone] ?? "text-muted-foreground";
  const displayMarketCents = card.marketValueCents * card.quantity;

  const displayedQtyString = qtyDraft ?? String(card.quantity);
  const parsedQty = Number.parseInt(displayedQtyString, 10);
  const isQtyValid = Number.isInteger(parsedQty) && parsedQty >= 1;
  const isQtyDirty = qtyDraft !== null && isQtyValid && parsedQty !== card.quantity;

  const isCostEditing = costDraft !== null;
  const rawParsedCents = isCostEditing ? tryParseDollarsToCents(costDraft) : card.costBasisCents;
  const isCostValid = isCostEditing && rawParsedCents !== null;
  const resolvedUnitCostCents =
    isCostEditing && rawParsedCents !== null
      ? costMode === "total" && card.quantity > 1
        ? Math.round(rawParsedCents / card.quantity)
        : rawParsedCents
      : card.costBasisCents;
  const isCostDirty = isCostEditing && isCostValid && resolvedUnitCostCents !== card.costBasisCents;

  function stepDraftQty(delta: number) {
    const base = isQtyValid ? parsedQty : card.quantity;
    const next = Math.max(1, base + delta);
    setQtyDraft(next === card.quantity ? null : String(next));
  }

  async function commitInlineQty() {
    if (!isQtyDirty || savingInline) return;
    setSavingInline(true);
    try {
      await onInlineSave(card, { quantity: parsedQty });
      setQtyDraft(null);
    } finally {
      setSavingInline(false);
    }
  }

  async function commitInlineCost() {
    if (!isCostEditing || !isCostValid || savingInline) return;
    if (!isCostDirty) {
      setCostDraft(null);
      return;
    }
    setSavingInline(true);
    try {
      await onInlineSave(card, { costBasisCents: resolvedUnitCostCents });
      setCostDraft(null);
      setCostMode("each");
    } finally {
      setSavingInline(false);
    }
  }

  return (
    <TableRow className="[content-visibility:auto] [contain-intrinsic-size:auto_56px]">
      <TableCell className="px-2 py-3">
        <input
          type="checkbox"
          aria-label={`Select ${card.name}`}
          checked={isSelected}
          onChange={(e) => onToggleSelect(card.id, e.target.checked)}
          className="h-4 w-4 rounded border-input bg-background accent-amber-500"
        />
      </TableCell>
      <TableCell className="max-w-[160px] px-2 py-3 lg:max-w-[240px] xl:max-w-[320px] 2xl:max-w-[380px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectCard(card)}
            className="truncate text-start font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:text-amber-300 dark:hover:text-amber-200"
          >
            {card.name}
          </button>
          {Boolean(card.imageUrl) && (
            <span
              title="Card artwork attached"
              aria-label={`${card.name} has artwork`}
              className="inline-flex shrink-0 items-center text-muted-foreground/75"
            >
              <ImageIcon className="h-3.5 w-3.5" />
            </span>
          )}
          {card.status && card.status !== "vaulted" && (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
            >
              {CARD_STATUS_LABELS[card.status]}
            </Badge>
          )}
          {hasAlert && (
            <Link
              href={`/notifications?cardId=${encodeURIComponent(card.id)}`}
              title="View notifications for this card"
              aria-label={`View notifications for ${card.name}`}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-600 transition-colors hover:bg-amber-500/25 dark:text-amber-300"
            >
              <Bell className="h-3 w-3" />
            </Link>
          )}
        </div>
        {(subtitle || collectionName || card.setName) && (
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            <span className="xl:hidden">
              {[
                CATEGORY_LABELS[card.category] ?? card.category,
                card.condition,
                card.setName,
                subtitle,
                collectionName,
              ]
                .filter(Boolean)
                .join(" • ")}
            </span>
            <span className="hidden xl:inline 2xl:hidden">
              {[card.setName, subtitle, collectionName].filter(Boolean).join(" • ")}
            </span>
            <span className="hidden 2xl:inline">
              {[subtitle, collectionName].filter(Boolean).join(" • ")}
            </span>
          </div>
        )}
      </TableCell>
      <TableCell className="hidden px-2.5 py-3 xl:table-cell">
        <Badge variant="secondary" className="text-xs font-medium">
          {CATEGORY_LABELS[card.category]}
        </Badge>
      </TableCell>
      <TableCell className="hidden max-w-[160px] truncate px-2.5 py-3 text-muted-foreground 2xl:table-cell">
        {card.setName} {card.year ? `(${card.year})` : ""}
      </TableCell>
      <TableCell className="hidden px-2.5 py-3 lg:table-cell">
        <Badge variant="outline" className={`text-xs font-medium ${condStyle}`}>
          {card.condition}
        </Badge>
      </TableCell>
      <TableCell className="px-2 py-3 text-right tabular-nums">
        <div className="inline-flex items-center justify-end gap-1">
          <div
            className={`inline-flex items-center gap-0.5 rounded-md border bg-background px-1 py-0.5 transition-colors ${
              isQtyDirty
                ? "border-amber-500/70 ring-1 ring-amber-500/25"
                : "border-border"
            }`}
          >
            <button
              type="button"
              disabled={savingInline || (isQtyValid ? parsedQty : card.quantity) <= 1}
              onClick={() => stepDraftQty(-1)}
              aria-label={`Decrease quantity for ${card.name}`}
              className="rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              −
            </button>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label={`Quantity for ${card.name}`}
              value={displayedQtyString}
              disabled={savingInline}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^\d]/g, "");
                setQtyDraft(digits);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void commitInlineQty();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setQtyDraft(null);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  stepDraftQty(1);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  stepDraftQty(-1);
                }
              }}
              className="w-10 bg-transparent text-center font-medium text-foreground outline-none"
            />
            <button
              type="button"
              disabled={savingInline}
              onClick={() => stepDraftQty(1)}
              aria-label={`Increase quantity for ${card.name}`}
              className="rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200 disabled:opacity-30"
            >
              +
            </button>
          </div>
          {qtyDraft !== null && (isQtyDirty || !isQtyValid) && (
            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                disabled={!isQtyDirty || savingInline}
                onClick={() => void commitInlineQty()}
                title="Save quantity"
                aria-label={`Save quantity for ${card.name}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 transition-colors hover:bg-emerald-500/25 disabled:opacity-40 dark:text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={savingInline}
                onClick={() => setQtyDraft(null)}
                title="Cancel quantity edit"
                aria-label={`Cancel quantity edit for ${card.name}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </TableCell>
      <TableCell className="hidden px-2.5 py-3 text-right tabular-nums text-muted-foreground xl:table-cell">
        {isCostEditing ? (
          <div className="inline-flex flex-col items-end gap-1">
            <div className="inline-flex items-center justify-end gap-1">
              <div
                className={`inline-flex items-center rounded-md border bg-background px-1.5 py-0.5 ${
                  isCostDirty
                    ? "border-amber-500/70 ring-1 ring-amber-500/25"
                    : "border-border"
                }`}
              >
                <span className="mr-0.5 text-xs text-muted-foreground">$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  aria-label={`Cost basis for ${card.name}`}
                  value={costDraft}
                  disabled={savingInline}
                  onChange={(e) => setCostDraft(e.target.value.replace(/[^\d.]/g, ""))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void commitInlineCost();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setCostDraft(null);
                      setCostMode("each");
                    }
                  }}
                  className="w-16 bg-transparent text-right text-sm font-medium text-foreground outline-none"
                />
              </div>
              <button
                type="button"
                disabled={!isCostValid || savingInline}
                onClick={() => void commitInlineCost()}
                title="Save cost"
                aria-label={`Save cost for ${card.name}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 transition-colors hover:bg-emerald-500/25 disabled:opacity-40 dark:text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={savingInline}
                onClick={() => {
                  setCostDraft(null);
                  setCostMode("each");
                }}
                title="Cancel cost edit"
                aria-label={`Cancel cost edit for ${card.name}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {card.quantity > 1 && (
              <div className="inline-flex items-center gap-1.5 text-[11px]">
                <div className="inline-flex overflow-hidden rounded border border-border bg-background">
                  <button
                    type="button"
                    onClick={() => {
                      setCostMode("each");
                      setCostDraft((resolvedUnitCostCents / 100).toFixed(2));
                    }}
                    className={`px-1.5 py-0.5 transition-colors ${
                      costMode === "each"
                        ? "bg-amber-500/20 font-medium text-amber-700 dark:text-amber-300"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    Each
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCostMode("total");
                      setCostDraft(((resolvedUnitCostCents * card.quantity) / 100).toFixed(2));
                    }}
                    className={`px-1.5 py-0.5 transition-colors ${
                      costMode === "total"
                        ? "bg-amber-500/20 font-medium text-amber-700 dark:text-amber-300"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    Total
                  </button>
                </div>
                {costMode === "total" && isCostValid && (
                  <span className="text-muted-foreground">
                    = {formatCents(resolvedUnitCostCents)} ea
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            title="Click to edit purchase price"
            aria-label={`Edit cost for ${card.name}`}
            onClick={() => {
              setCostMode("each");
              setCostDraft((card.costBasisCents / 100).toFixed(2));
            }}
            className="rounded px-1 py-0.5 text-right underline-offset-4 transition-colors hover:bg-muted/60 hover:text-foreground hover:underline hover:decoration-dashed"
          >
            <div>
              {formatCents(card.costBasisCents)}
              {card.quantity > 1 && <span className="ml-1 text-[11px] opacity-80">ea</span>}
            </div>
            {card.quantity > 1 && (
              <div className="text-[11px] text-muted-foreground/80">
                Total {formatCents(card.costBasisCents * card.quantity)}
              </div>
            )}
          </button>
        )}
      </TableCell>
      <TableCell className="px-2 py-3 text-right tabular-nums">
        <div className="font-semibold text-foreground">{formatCents(card.marketValueCents)}</div>
        <div className="text-[11px] text-muted-foreground xl:hidden">
          Cost {formatCents(card.costBasisCents)}
        </div>
        {card.quantity > 1 && (
          <div className="text-xs text-muted-foreground">
            Total {formatCents(displayMarketCents)}
          </div>
        )}
        {card.listedPriceCents > 0 && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300">
            Ask {formatCents(card.listedPriceCents)}
            {(() => {
              const spread = computeAskSpreadPercent(
                card.marketValueCents,
                card.listedPriceCents
              );
              return spread !== null ? ` (${spread >= 0 ? "+" : ""}${spread}%)` : "";
            })()}
          </div>
        )}
        <div
          title={syncInfo.detailText}
          suppressHydrationWarning
          className={`mt-0.5 flex items-center justify-end gap-1.5 text-xs font-medium ${syncToneClass}`}
        >
          <span suppressHydrationWarning>{syncInfo.shortLabel}</span>
          {card.priceLocked ? (
            <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0 text-[11px] text-amber-700 dark:text-amber-300">
              Locked
            </span>
          ) : card.priceConfidence === "high" ? (
            <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0 text-[11px] text-emerald-700 dark:text-emerald-300">
              High
            </span>
          ) : card.priceConfidence === "medium" ? (
            <span className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0 text-[11px] text-amber-700 dark:text-amber-300">
              Med ({Math.min(4, Math.max(2, card.priceSampleCount))}/5)
            </span>
          ) : card.priceConfidence === "low" ? (
            <span className="rounded border border-rose-500/35 bg-rose-500/10 px-1.5 py-0 text-[11px] text-rose-700 dark:text-rose-300">
              Low ({Math.max(1, card.priceSampleCount)}/5)
            </span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="px-2 py-3 text-right">
        <div className="inline-flex items-center gap-0.5">
          <a
            href={getEbaySoldUrl(buildCardCompQuery(card))}
            target="_blank"
            rel="noopener noreferrer"
            title="Check eBay Sold Comps"
            aria-label={`Check sold comps for ${card.name}`}
            className={`${buttonVariants({ variant: "ghost", size: "icon" })} h-8 w-8 text-muted-foreground hover:text-amber-600 dark:hover:text-amber-700 dark:text-amber-300`}
          >
            <ExternalLink className="h-4 w-4" />
          </a>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onEditCard(card)}
            aria-label={`Edit ${card.name}`}
            className="h-8 w-8 text-muted-foreground hover:text-amber-600 dark:hover:text-amber-700 dark:text-amber-300"
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onDeleteCard(card.id)}
            aria-label={`Delete ${card.name}`}
            className="h-8 w-8 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
});

/** Inventory data table for cards with selection, risk/liquidity badges, pricing, and row actions. */
export function CollectionTable({
  cards,
  selectedIds,
  onToggleSelectAll,
  onToggleSelectCard,
  collectionNamesById,
  onSelectCard,
  onInlineSave,
  onEditCard,
  onDeleteCard,
  alertCardIds,
}: CollectionTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-8 px-2">
            <input
              type="checkbox"
              aria-label="Select all visible cards"
              checked={cards.length > 0 && cards.every((c) => selectedIds.has(c.id))}
              onChange={(e) => onToggleSelectAll(e.target.checked)}
              className="h-4 w-4 rounded border-input bg-background accent-amber-500"
            />
          </TableHead>
          <TableHead className="px-2">Card</TableHead>
          <TableHead className="hidden px-2.5 xl:table-cell">Category</TableHead>
          <TableHead className="hidden px-2.5 2xl:table-cell">Set</TableHead>
          <TableHead className="hidden px-2.5 lg:table-cell">Cond.</TableHead>
          <TableHead className="px-2 text-right">Qty</TableHead>
          <TableHead className="hidden px-2.5 text-right xl:table-cell">Cost</TableHead>
          <TableHead className="px-2 text-right">Market</TableHead>
          <TableHead className="px-2 text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cards.map((card) => (
          <CollectionCardRow
            key={card.id}
            card={card}
            isSelected={selectedIds.has(card.id)}
            hasAlert={Boolean(alertCardIds?.has(card.id))}
            collectionName={card.collectionId ? (collectionNamesById[card.collectionId] ?? null) : null}
            onToggleSelect={onToggleSelectCard}
            onSelectCard={onSelectCard}
            onInlineSave={onInlineSave}
            onEditCard={onEditCard}
            onDeleteCard={onDeleteCard}
          />
        ))}
      </TableBody>
    </Table>
  );
}
