"use client";

import { ExternalLink, Pencil, Trash2 } from "lucide-react";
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
import type { CardMomentum } from "@/lib/hygiene";
import {
  calculateNetProceedsCents,
  evaluateCardRisk,
  type LiquidationFeeConfig,
} from "@/lib/intelligence";
import { formatCents } from "@/lib/portfolio";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import type { CardAthInfo } from "@/lib/tickerAndAth";
import {
  CARD_STATUS_LABELS,
  CATEGORY_LABELS,
  parseCardAttributes,
} from "@/lib/validation";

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

interface CollectionTableProps {
  cards: CardRow[];
  selectedIds: Set<string>;
  onToggleSelectAll: (checked: boolean) => void;
  onToggleSelectCard: (cardId: string, checked: boolean) => void;
  collectionNamesById: Record<string, string>;
  valuationMode: "gross" | "net";
  feeConfig: LiquidationFeeConfig;
  momentumByCardId: Record<string, CardMomentum>;
  athByCardId: Record<string, CardAthInfo>;
  onSelectCard: (card: CardRow) => void;
  onQuantityStep: (card: CardRow, delta: number) => void;
  onEditCard: (card: CardRow) => void;
  onDeleteCard: (cardId: string) => void;
}

/** Inventory data table for cards with selection, risk/liquidity badges, pricing, and row actions. */
export function CollectionTable({
  cards,
  selectedIds,
  onToggleSelectAll,
  onToggleSelectCard,
  collectionNamesById,
  valuationMode,
  feeConfig,
  momentumByCardId,
  athByCardId,
  onSelectCard,
  onQuantityStep,
  onEditCard,
  onDeleteCard,
}: CollectionTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-10 px-4">
            <input
              type="checkbox"
              aria-label="Select all visible cards"
              checked={cards.length > 0 && cards.every((c) => selectedIds.has(c.id))}
              onChange={(e) => onToggleSelectAll(e.target.checked)}
              className="h-4 w-4 rounded border-input bg-background accent-amber-500"
            />
          </TableHead>
          <TableHead className="px-4">Card</TableHead>
          <TableHead className="px-4">Category</TableHead>
          <TableHead className="px-4">Set</TableHead>
          <TableHead className="px-4">Cond.</TableHead>
          <TableHead className="px-4 text-right">Qty</TableHead>
          <TableHead className="px-4 text-right">Cost</TableHead>
          <TableHead className="px-4 text-right">Market</TableHead>
          <TableHead className="px-4 text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cards.map((card) => {
          const subtitle = formatCardSubtitle(card);
          const colName = card.collectionId ? collectionNamesById[card.collectionId] : null;
          const condStyle =
            CONDITION_BADGE_STYLES[card.condition] ??
            "border-border bg-muted text-muted-foreground";

          const syncInfo = getPriceSyncDisplay(card.lastPriceSyncAt, card.lastPriceSyncStatus);
          const syncToneClass =
            syncInfo.tone === "emerald"
              ? "text-emerald-600 dark:text-emerald-400"
              : syncInfo.tone === "amber"
                ? "text-amber-600 dark:text-amber-300"
                : syncInfo.tone === "rose"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-muted-foreground";

          const risk = evaluateCardRisk({
            category: card.category,
            year: card.year,
            condition: card.condition,
            marketValueCents: card.marketValueCents,
          });
          const attrs = parseCardAttributes(card.attributes);
          const liquidityTier =
            typeof attrs.liquidityTier === "string" ? attrs.liquidityTier : null;
          const displayMarketCents =
            valuationMode === "net"
              ? calculateNetProceedsCents(card.marketValueCents, card.quantity, feeConfig)
              : card.marketValueCents * card.quantity;

          return (
            <TableRow key={card.id}>
              <TableCell className="px-4 py-3">
                <input
                  type="checkbox"
                  aria-label={`Select ${card.name}`}
                  checked={selectedIds.has(card.id)}
                  onChange={(e) => onToggleSelectCard(card.id, e.target.checked)}
                  className="h-4 w-4 rounded border-input bg-background accent-amber-500"
                />
              </TableCell>
              <TableCell className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectCard(card)}
                    className="text-left font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:hover:text-amber-700 dark:text-amber-300"
                  >
                    {card.name}
                  </button>
                  {card.status && card.status !== "vaulted" && (
                    <Badge
                      variant="outline"
                      className="border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                    >
                      {CARD_STATUS_LABELS[card.status]}
                    </Badge>
                  )}
                  {risk && risk.level !== "muted" && (
                    <Badge
                      variant="outline"
                      title={risk.detail}
                      className={`text-[10px] ${
                        risk.level === "amber"
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {risk.label}
                    </Badge>
                  )}
                  {liquidityTier && (
                    <Badge
                      variant="outline"
                      className={`text-[10px] capitalize ${
                        liquidityTier === "liquid"
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : liquidityTier === "moderate"
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-border bg-muted text-muted-foreground"
                      }`}
                    >
                      {liquidityTier}
                    </Badge>
                  )}
                </div>
                {(subtitle || colName) && (
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {[subtitle, colName].filter(Boolean).join(" • ")}
                  </div>
                )}
              </TableCell>
              <TableCell className="px-4 py-3">
                <Badge variant="secondary" className="text-xs font-medium">
                  {CATEGORY_LABELS[card.category]}
                </Badge>
              </TableCell>
              <TableCell className="px-4 py-3 text-muted-foreground">
                {card.setName} {card.year ? `(${card.year})` : ""}
              </TableCell>
              <TableCell className="px-4 py-3">
                <Badge variant="outline" className={`text-xs font-medium ${condStyle}`}>
                  {card.condition}
                </Badge>
              </TableCell>
              <TableCell className="px-4 py-3 text-right tabular-nums">
                <div className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-1 py-0.5">
                  <button
                    type="button"
                    disabled={card.quantity <= 1}
                    onClick={() => onQuantityStep(card, -1)}
                    aria-label={`Decrease quantity for ${card.name}`}
                    className="rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="min-w-[1.5rem] text-center font-medium text-foreground">
                    {card.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onQuantityStep(card, 1)}
                    aria-label={`Increase quantity for ${card.name}`}
                    className="rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-amber-600 dark:hover:text-amber-700 dark:text-amber-300"
                  >
                    +
                  </button>
                </div>
              </TableCell>
              <TableCell className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                <div>{formatCents(card.costBasisCents * card.quantity)}</div>
                {card.quantity > 1 && (
                  <div className="text-[11px] text-muted-foreground/80">
                    {formatCents(card.costBasisCents)} ea
                  </div>
                )}
              </TableCell>
              <TableCell className="px-4 py-3 text-right tabular-nums">
                <div className="font-semibold text-foreground">
                  {formatCents(displayMarketCents)}
                </div>
                {valuationMode === "net" ? (
                  <div className="text-[11px] text-amber-600 dark:text-amber-300/80">
                    Net ({formatCents(card.marketValueCents * card.quantity)} gross)
                  </div>
                ) : (
                  card.quantity > 1 && (
                    <div className="text-[11px] text-muted-foreground">
                      {formatCents(card.marketValueCents)} ea
                    </div>
                  )
                )}
                {momentumByCardId[card.id] &&
                  momentumByCardId[card.id].direction !== "flat" && (
                    <div
                      className={`mt-0.5 text-[11px] font-medium ${
                        momentumByCardId[card.id].direction === "rising"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {momentumByCardId[card.id].direction === "rising"
                        ? `↗ +${momentumByCardId[card.id].deltaPercent}%`
                        : `↘ ${momentumByCardId[card.id].deltaPercent}%`}
                    </div>
                  )}
                {athByCardId[card.id] && (
                  <div
                    className={`mt-0.5 text-[10px] font-medium ${
                      athByCardId[card.id].atAth
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground"
                    }`}
                  >
                    {athByCardId[card.id].atAth
                      ? "At ATH!"
                      : `${athByCardId[card.id].offPeakPercent}% from peak`}
                  </div>
                )}
                <div
                  title={syncInfo.detailText}
                  className={`mt-0.5 text-[11px] font-medium ${syncToneClass}`}
                >
                  {syncInfo.shortLabel}
                </div>
              </TableCell>
              <TableCell className="px-4 py-3 text-right">
                <div className="inline-flex items-center gap-1">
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
        })}
      </TableBody>
    </Table>
  );
}
