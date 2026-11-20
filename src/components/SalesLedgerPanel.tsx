"use client";

import { Trash2 } from "lucide-react";
import type { SaleRow } from "@/db/schema";
import { formatCents, type SalesSummary } from "@/lib/portfolio";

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
  return (
    <div className="p-5">
      {summary && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
            <p className="text-xs text-zinc-400">
              Total Proceeds ({summary.totalQuantitySold} sold)
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-white">
              {formatCents(summary.totalProceedsCents)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
            <p className="text-xs text-zinc-400">Sold Cost Basis</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-zinc-200">
              {formatCents(summary.totalCostBasisCents)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
            <p className="text-xs text-zinc-400">Realized Gain / Loss</p>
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

      {loading ? (
        <p className="py-10 text-center text-sm text-zinc-500">Loading sales ledger...</p>
      ) : sales.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">
          No sales logged yet. Open any card and click <strong>Log Sale</strong> to record a sale.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800/80 text-xs uppercase tracking-wider text-zinc-500">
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
            <tbody className="divide-y divide-zinc-800/60">
              {sales.map((s) => {
                const proceeds = s.salePriceCents * s.quantity;
                const cost = s.costBasisCents * s.quantity;
                const pnl = proceeds - cost;
                return (
                  <tr key={s.id} className="hover:bg-zinc-800/30">
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{s.cardName}</p>
                      {s.setName && <p className="text-xs text-zinc-500">{s.setName}</p>}
                    </td>
                    <td className="px-4 py-3 text-zinc-300">{s.platform || "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-zinc-300">
                      {s.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-white">
                      {formatCents(proceeds)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-medium tabular-nums ${
                        pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {pnl >= 0 ? "+" : ""}
                      {formatCents(pnl)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-zinc-400">
                      {new Date(s.soldAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteSale(s.id)}
                        aria-label={`Delete sale for ${s.cardName}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-400"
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
