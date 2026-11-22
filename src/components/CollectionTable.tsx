"use client";

import { ExternalLink, Pencil, Trash2 } from "lucide-react";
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
  GRADED: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  NM: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  LP: "border-zinc-700 bg-zinc-800/80 text-zinc-300",
  MP: "border-zinc-700 bg-zinc-800/60 text-zinc-400",
  HP: "border-orange-500/30 bg-orange-500/10 text-orange-300",
  DMG: "border-rose-500/30 bg-rose-500/10 text-rose-300",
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
    <table className="w-full text-left text-sm">
      <thead className="border-b border-zinc-800/80 text-xs uppercase tracking-wider text-zinc-500">
        <tr>
          <th className="w-10 px-4 py-3.5">
            <input
              type="checkbox"
              aria-label="Select all visible cards"
              checked={cards.length > 0 && cards.every((c) => selectedIds.has(c.id))}
              onChange={(e) => onToggleSelectAll(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-amber-400"
            />
          </th>
          <th className="px-5 py-3.5">Card</th>
          <th className="px-5 py-3.5">Category</th>
          <th className="px-5 py-3.5">Set</th>
          <th className="px-5 py-3.5">Cond.</th>
          <th className="px-5 py-3.5 text-right">Qty</th>
          <th className="px-5 py-3.5 text-right">Cost</th>
          <th className="px-5 py-3.5 text-right">Market</th>
          <th className="px-5 py-3.5 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-800/60">
        {cards.map((card) => {
          const subtitle = formatCardSubtitle(card);
          const colName = card.collectionId ? collectionNamesById[card.collectionId] : null;
          const condStyle =
            CONDITION_BADGE_STYLES[card.condition] ??
            "border-zinc-700 bg-zinc-800 text-zinc-300";

          const syncInfo = getPriceSyncDisplay(card.lastPriceSyncAt, card.lastPriceSyncStatus);
          const syncToneClass =
            syncInfo.tone === "emerald"
              ? "text-emerald-400"
              : syncInfo.tone === "amber"
                ? "text-amber-300"
                : syncInfo.tone === "rose"
                  ? "text-rose-400"
                  : "text-zinc-500";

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
            <tr key={card.id} className="transition hover:bg-zinc-800/35">
              <td className="px-4 py-3.5">
                <input
                  type="checkbox"
                  aria-label={`Select ${card.name}`}
                  checked={selectedIds.has(card.id)}
                  onChange={(e) => onToggleSelectCard(card.id, e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-amber-400"
                />
              </td>
              <td className="px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCard(card)}
                    className="text-left font-medium text-white transition hover:text-amber-300 hover:underline"
                  >
                    {card.name}
                  </button>
                  {card.status && card.status !== "vaulted" && (
                    <span className="rounded-md border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      {CARD_STATUS_LABELS[card.status]}
                    </span>
                  )}
                  {risk && risk.level !== "muted" && (
                    <span
                      title={risk.detail}
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                        risk.level === "amber"
                          ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      }`}
                    >
                      {risk.label}
                    </span>
                  )}
                  {liquidityTier && (
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                        liquidityTier === "liquid"
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : liquidityTier === "moderate"
                            ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                            : "border-zinc-700 bg-zinc-800/80 text-zinc-400"
                      }`}
                    >
                      {liquidityTier}
                    </span>
                  )}
                </div>
                {(subtitle || colName) && (
                  <div className="mt-0.5 text-xs text-zinc-400">
                    {[subtitle, colName].filter(Boolean).join(" • ")}
                  </div>
                )}
              </td>
              <td className="px-5 py-3.5">
                <span className="rounded-md border border-zinc-700/80 bg-zinc-800/60 px-2 py-0.5 text-xs font-medium text-zinc-300">
                  {CATEGORY_LABELS[card.category]}
                </span>
              </td>
              <td className="px-5 py-3.5 text-zinc-400">
                {card.setName} {card.year ? `(${card.year})` : ""}
              </td>
              <td className="px-5 py-3.5">
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium ${condStyle}`}
                >
                  {card.condition}
                </span>
              </td>
              <td className="px-5 py-3.5 text-right tabular-nums text-zinc-300">
                <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/70 px-1 py-0.5">
                  <button
                    type="button"
                    disabled={card.quantity <= 1}
                    onClick={() => onQuantityStep(card, -1)}
                    aria-label={`Decrease quantity for ${card.name}`}
                    className="rounded px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="min-w-[1.5rem] text-center font-medium text-zinc-200">
                    {card.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onQuantityStep(card, 1)}
                    aria-label={`Increase quantity for ${card.name}`}
                    className="rounded px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                  >
                    +
                  </button>
                </div>
              </td>
              <td className="px-5 py-3.5 text-right tabular-nums text-zinc-400">
                <div>{formatCents(card.costBasisCents * card.quantity)}</div>
                {card.quantity > 1 && (
                  <div className="text-[11px] text-zinc-500">
                    {formatCents(card.costBasisCents)} ea
                  </div>
                )}
              </td>
              <td className="px-5 py-3.5 text-right tabular-nums">
                <div className="font-semibold text-white">
                  {formatCents(displayMarketCents)}
                </div>
                {valuationMode === "net" ? (
                  <div className="text-[11px] text-amber-300/80">
                    Net ({formatCents(card.marketValueCents * card.quantity)} gross)
                  </div>
                ) : (
                  card.quantity > 1 && (
                    <div className="text-[11px] text-zinc-400">
                      {formatCents(card.marketValueCents)} ea
                    </div>
                  )
                )}
                {momentumByCardId[card.id] &&
                  momentumByCardId[card.id].direction !== "flat" && (
                    <div
                      className={`mt-0.5 text-[11px] font-medium ${
                        momentumByCardId[card.id].direction === "rising"
                          ? "text-emerald-400"
                          : "text-rose-400"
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
                      athByCardId[card.id].atAth ? "text-emerald-400" : "text-zinc-500"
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
              </td>
              <td className="px-5 py-3.5 text-right">
                <div className="inline-flex items-center gap-1">
                  <a
                    href={getEbaySoldUrl(buildCardCompQuery(card))}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Check eBay Sold Comps"
                    aria-label={`Check sold comps for ${card.name}`}
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onEditCard(card)}
                    aria-label={`Edit ${card.name}`}
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCard(card.id)}
                    aria-label={`Delete ${card.name}`}
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
