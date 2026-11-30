import { and, eq, notInArray, sql } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards } from "@/db/schema";
import type { CategoryBreakdown, PortfolioSummary } from "./portfolio";
import { CATEGORIES, NON_OWNED_STATUSES, type CardCategory } from "./validation";

/**
 * Computes PortfolioSummary directly in SQLite (`GROUP BY category`) so `/`
 * avoids transferring and iterating full card payloads just for KPI totals.
 */
export function queryPortfolioSummarySql(db: WaxlyDb, userId?: string): PortfolioSummary {
  const statusFilter = notInArray(cards.status, [...NON_OWNED_STATUSES]);
  const whereClause = userId ? and(eq(cards.userId, userId), statusFilter) : statusFilter;
  const rows = db
    .select({
      category: cards.category,
      totalQuantity: sql<number>`coalesce(sum(${cards.quantity}), 0)`,
      cardCount: sql<number>`count(*)`,
      costBasisCents: sql<number>`coalesce(sum(${cards.costBasisCents} * ${cards.quantity}), 0)`,
      marketValueCents: sql<number>`coalesce(sum(${cards.marketValueCents} * ${cards.quantity}), 0)`,
    })
    .from(cards)
    .where(whereClause)
    .groupBy(cards.category)
    .all();

  const byCategory: Record<CardCategory, CategoryBreakdown> = {
    mtg: { category: "mtg", cardCount: 0, totalQuantity: 0, costBasisCents: 0, marketValueCents: 0, gainLossCents: 0 },
    pokemon: { category: "pokemon", cardCount: 0, totalQuantity: 0, costBasisCents: 0, marketValueCents: 0, gainLossCents: 0 },
    baseball: { category: "baseball", cardCount: 0, totalQuantity: 0, costBasisCents: 0, marketValueCents: 0, gainLossCents: 0 },
    basketball: { category: "basketball", cardCount: 0, totalQuantity: 0, costBasisCents: 0, marketValueCents: 0, gainLossCents: 0 },
    football: { category: "football", cardCount: 0, totalQuantity: 0, costBasisCents: 0, marketValueCents: 0, gainLossCents: 0 },
  };

  let uniqueCards = 0;
  let totalQuantity = 0;
  let totalCostBasisCents = 0;
  let totalMarketValueCents = 0;

  for (const row of rows) {
    const qty = Number(row.totalQuantity);
    const count = Number(row.cardCount);
    const cost = Number(row.costBasisCents);
    const market = Number(row.marketValueCents);
    totalQuantity += qty;
    uniqueCards += count;
    totalCostBasisCents += cost;
    totalMarketValueCents += market;

    if ((CATEGORIES as readonly string[]).includes(row.category)) {
      byCategory[row.category] = {
        category: row.category,
        cardCount: count,
        totalQuantity: qty,
        costBasisCents: cost,
        marketValueCents: market,
        gainLossCents: market - cost,
      };
    }
  }

  const unrealizedGainLossCents = totalMarketValueCents - totalCostBasisCents;
  const roiPercent =
    totalCostBasisCents > 0 ? (unrealizedGainLossCents / totalCostBasisCents) * 100 : null;

  return {
    uniqueCards,
    totalQuantity,
    totalCostBasisCents,
    totalMarketValueCents,
    unrealizedGainLossCents,
    roiPercent,
    byCategory,
  };
}
