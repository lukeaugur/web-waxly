"use client";

import Link from "next/link";
import { ArrowRight, Trash2 } from "lucide-react";
import type { SaleRow } from "@/db/schema";
import { calculateThesisRoi } from "@/lib/digest";
import { formatCents, type SalesSummary } from "@/lib/portfolio";
import { BUY_THESIS_LABELS, type BuyThesis } from "@/lib/cardConstants";

interface SalesLedgerPanelProps {
  sales: SaleRow[];
  summary: SalesSummary | null;
  loading: boolean;
  onDeleteSale: (saleId: string) => void;
}

export function SalesLedgerPanel({
  sales,
  summary,
  loading,
  onDeleteSale,
}: SalesLedgerPanelProps) {
  const thesisRoi = calculateThesisRoi(sales);

  return (
    <div className="p-5">
      {summary && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-background p-3.5">
            <p className="text-xs text-muted-foreground">
              Total Proceeds ({summary.totalQuantitySold} sold)
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatCents(summary.totalProceedsCents)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3.5">
            <p className="text-xs text-muted-foreground">Sold Cost Basis</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {formatCents(summary.totalCostBasisCents)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3.5">
            <p className="text-xs text-muted-foreground">Realized Gain / Loss</p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                summary.realizedGainLossCents >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {summary.realizedGainLossCents >= 0 ? "+" : ""}
              {formatCents(summary.realizedGainLossCents)}
            </p>
          </div>
        </div>
      )}

      {thesisRoi.length > 0 && (
        <div className="mb-4 rounded-xl border border-border bg-background p-3.5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Realized ROI by Buy Thesis
          </p>
          <div className="flex flex-wrap gap-2">
            {thesisRoi.map((t) => {
              const pos = t.realizedGainLossCents >= 0;
              return (
                <div
                  key={t.thesis}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-foreground">{t.label}</span>{" "}
                  <span className="text-muted-foreground">({t.count} sold)</span>:{" "}
                  <span className={pos ? "font-semibold text-emerald-400" : "font-semibold text-rose-400"}>
                    {pos ? "+" : ""}
                    {formatCents(t.realizedGainLossCents)}
                    {t.roiPercent !== null ? ` (${pos ? "+" : ""}${t.roiPercent}%)` : ""}
                  </span>
                </div>
              );
            })}
          </div>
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
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Card</th>
                <th className="px-4 py-3">Platform</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Proceeds</th>
                <th className="px-4 py-3 text-right">Realized P&amp;L</th>
                <th className="px-4 py-3 text-right">Date</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sales.map((s) => {
                const proceeds = s.salePriceCents * s.quantity;
                const feesAndShipping = (s.feesCents ?? 0) + (s.shippingCents ?? 0);
                const cost = s.costBasisCents * s.quantity;
                const pnl = proceeds - feesAndShipping - cost;
                return (
                  <tr key={s.id} className="hover:bg-muted">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-foreground">{s.cardName}</p>
                        {s.buyThesis && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-200">
                            {BUY_THESIS_LABELS[s.buyThesis as BuyThesis] ?? s.buyThesis}
                          </span>
                        )}
                      </div>
                      {s.setName && <p className="text-xs text-muted-foreground">{s.setName}</p>}
                    </td>
                    <td className="px-4 py-3 text-foreground/90">{s.platform || "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground/90">
                      {s.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                      {formatCents(proceeds)}
                      {feesAndShipping > 0 && (
                        <p className="text-[10px] font-normal text-muted-foreground">
                          -{formatCents(feesAndShipping)} fees/ship
                        </p>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-medium tabular-nums ${
                        pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {pnl >= 0 ? "+" : ""}
                      {formatCents(pnl)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                      {new Date(s.soldAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteSale(s.id)}
                        aria-label={`Delete sale for ${s.cardName}`}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
