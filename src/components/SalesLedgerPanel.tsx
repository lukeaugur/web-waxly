"use client";

import Link from "next/link";
import { ArrowRight, Trash2 } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { SaleRow } from "@/db/schema";
import { calculateThesisRoi } from "@/lib/digest";
import { formatCents, type SalesSummary } from "@/lib/portfolio";
import { BUY_THESIS_LABELS, type BuyThesis } from "@/lib/cardConstants";

interface SalesLedgerPanelProps {
  sales: SaleRow[];
  summary: SalesSummary | null;
  loading: boolean;
  hideSummary?: boolean;
  onSelectSale?: (sale: SaleRow) => void;
  onDeleteSale: (saleId: string) => void;
}

export function SalesLedgerPanel({
  sales,
  summary,
  loading,
  hideSummary = false,
  onSelectSale,
  onDeleteSale,
}: SalesLedgerPanelProps) {
  const thesisRoi = calculateThesisRoi(sales);

  return (
    <div>
      {!hideSummary && summary && (
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-background px-4 py-3">
            <p className="text-xs text-muted-foreground">
              Total Proceeds ({summary.totalQuantitySold} sold)
            </p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {formatCents(summary.totalProceedsCents)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background px-4 py-3">
            <p className="text-xs text-muted-foreground">Sold Cost Basis</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {formatCents(summary.totalCostBasisCents)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background px-4 py-3">
            <p className="text-xs text-muted-foreground">Realized Gain / Loss</p>
            <p
              className={`mt-0.5 text-lg font-bold tabular-nums ${
                summary.realizedGainLossCents >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {summary.realizedGainLossCents >= 0 ? "+" : ""}
              {formatCents(summary.realizedGainLossCents)}
            </p>
          </div>
        </div>
      )}

      {thesisRoi.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-muted/20 px-5 py-2.5">
          <span className="text-xs font-medium text-muted-foreground">ROI by Thesis:</span>
          {thesisRoi.map((t) => {
            const pos = t.realizedGainLossCents >= 0;
            return (
              <div
                key={t.thesis}
                className="rounded-md border border-border bg-card px-2.5 py-1 text-xs"
              >
                <span className="font-medium text-foreground">{t.label}</span>{" "}
                <span className="text-muted-foreground">({t.count})</span>:{" "}
                <span
                  className={
                    pos
                      ? "font-semibold text-emerald-600 dark:text-emerald-400"
                      : "font-semibold text-rose-600 dark:text-rose-400"
                  }
                >
                  {pos ? "+" : ""}
                  {formatCents(t.realizedGainLossCents)}
                  {t.roiPercent !== null ? ` (${pos ? "+" : ""}${t.roiPercent}%)` : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Loading sales ledger...</p>
      ) : sales.length === 0 ? (
        <div className="space-y-3 py-10 text-center text-sm text-muted-foreground">
          <p>
            No sales logged yet. Open any card and click <strong>Log Sale</strong> to record a sale.
          </p>
          <Link
            href="/collection"
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
          >
            Go to Collection <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Card</TableHead>
              <TableHead>Platform</TableHead>
              <TableHead className="text-end">Qty</TableHead>
              <TableHead className="text-end">Proceeds</TableHead>
              <TableHead className="text-end">Realized P&amp;L</TableHead>
              <TableHead className="text-end">Date</TableHead>
              <TableHead className="text-end">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sales.map((s) => {
              const proceeds = s.salePriceCents * s.quantity;
              const feesAndShipping = (s.feesCents ?? 0) + (s.shippingCents ?? 0);
              const cost = s.costBasisCents * s.quantity;
              const pnl = proceeds - feesAndShipping - cost;
              return (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {onSelectSale ? (
                        <button
                          type="button"
                          onClick={() => onSelectSale(s)}
                          className="text-start font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                        >
                          {s.cardName}
                        </button>
                      ) : (
                        <span className="font-medium text-foreground">{s.cardName}</span>
                      )}
                      {s.buyThesis && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-200">
                          {BUY_THESIS_LABELS[s.buyThesis as BuyThesis] ?? s.buyThesis}
                        </span>
                      )}
                    </div>
                    {s.setName && (
                      <p className="text-xs leading-tight text-muted-foreground">{s.setName}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-foreground/90">
                    {s.platform || "—"}
                  </TableCell>
                  <TableCell className="text-end tabular-nums text-foreground/90">
                    {s.quantity}
                  </TableCell>
                  <TableCell className="text-end font-medium tabular-nums text-foreground">
                    <div>{formatCents(proceeds)}</div>
                    {s.quantity > 1 && (
                      <p className="text-[11px] font-normal leading-tight text-muted-foreground">
                        {formatCents(s.salePriceCents)} ea
                      </p>
                    )}
                    {feesAndShipping > 0 && (
                      <p className="text-[10px] font-normal leading-tight text-muted-foreground">
                        -{formatCents(feesAndShipping)} fees/ship
                      </p>
                    )}
                  </TableCell>
                  <TableCell
                    className={`text-end font-medium tabular-nums ${
                      pnl >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {pnl >= 0 ? "+" : ""}
                    {formatCents(pnl)}
                  </TableCell>
                  <TableCell className="text-end text-xs text-muted-foreground" suppressHydrationWarning>
                    {new Date(s.soldAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-end">
                    <button
                      type="button"
                      onClick={() => onDeleteSale(s.id)}
                      aria-label={`Delete sale for ${s.cardName}`}
                      className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
