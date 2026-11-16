import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { calculatePortfolioSummary, formatCents } from "@/lib/portfolio";
import type { CardCategory } from "@/lib/validation";

export const dynamic = "force-dynamic";

const CATEGORY_LABELS: Record<CardCategory, string> = {
  mtg: "Magic: The Gathering",
  baseball: "Baseball",
  basketball: "Basketball",
  football: "Football",
};

export default function HomePage() {
  const db = getDb();
  const allCards = db.select().from(cards).orderBy(desc(cards.updatedAt)).all();
  const summary = calculatePortfolioSummary(
    allCards.map((c) => ({
      category: c.category,
      quantity: c.quantity,
      costBasisCents: c.costBasisCents,
      marketValueCents: c.marketValueCents,
    }))
  );

  const gainPositive = summary.unrealizedGainLossCents >= 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Waxly</h1>
          <p className="mt-1 text-sm text-slate-400">
            Local-first trading card &amp; portfolio organizer
          </p>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          SQLite Local Vault
        </span>
      </header>

      <section aria-label="Portfolio summary" className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Market Value</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatCents(summary.totalMarketValueCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Cost Basis</p>
          <p className="mt-2 text-2xl font-semibold text-slate-200">
            {formatCents(summary.totalCostBasisCents)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Unrealized Gain / Loss
          </p>
          <p
            className={`mt-2 text-2xl font-semibold ${
              gainPositive ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {gainPositive ? "+" : ""}
            {formatCents(summary.unrealizedGainLossCents)}
            {summary.roiPercent !== null ? ` (${summary.roiPercent}%)` : ""}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Total Cards</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {summary.totalQuantity}{" "}
            <span className="text-sm font-normal text-slate-400">
              ({summary.uniqueCards} unique)
            </span>
          </p>
        </div>
      </section>

      <section aria-label="Collection table" className="rounded-xl border border-slate-800 bg-slate-900/40">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-lg font-semibold text-white">Collection</h2>
          <span className="text-xs text-slate-400">
            Run <code className="rounded bg-slate-800 px-1.5 py-0.5">pnpm db:seed</code> for sample data
          </span>
        </div>

        {allCards.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-400">
            No cards in your vault yet. Phase 3 will add the Add Card modal &amp; CSV importer.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-5 py-3">Card</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Set</th>
                  <th className="px-5 py-3">Cond.</th>
                  <th className="px-5 py-3 text-right">Qty</th>
                  <th className="px-5 py-3 text-right">Cost</th>
                  <th className="px-5 py-3 text-right">Market</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {allCards.map((card) => (
                  <tr key={card.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-medium text-white">{card.name}</td>
                    <td className="px-5 py-3 text-slate-300">{CATEGORY_LABELS[card.category]}</td>
                    <td className="px-5 py-3 text-slate-400">
                      {card.setName} {card.year ? `(${card.year})` : ""}
                    </td>
                    <td className="px-5 py-3 text-slate-300">{card.condition}</td>
                    <td className="px-5 py-3 text-right text-slate-300">{card.quantity}</td>
                    <td className="px-5 py-3 text-right text-slate-400">
                      {formatCents(card.costBasisCents)}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-white">
                      {formatCents(card.marketValueCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
