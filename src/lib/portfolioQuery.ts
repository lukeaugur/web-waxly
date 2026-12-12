import { and, eq, notInArray, sql } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards } from "@/db/schema";
import type { CategoryBreakdown, PortfolioSummary } from "./portfolio";
import { NON_OWNED_STATUSES, type CardCategory } from "./validation";

/**
 * Computes PortfolioSummary directly in SQLite (`GROUP BY category`) so `/`
 * avoids transferring and iterating full card payloads just for KPI totals.
 */
export function queryPortfolioSummarySql(
  db: WaxlyDb,
  userId?: string,
  activeCategories?: readonly string[]
): PortfolioSummary {
  const statusFilter = notInArray(cards.status, [...NON_OWNED_STATUSES]);
  const whereClause = userId ? and(eq(cards.userId, userId), statusFilter) : statusFilter;
  const rows = db
    .select({
      category: cards.category,
      totalQuantity: sql<number>`coalesce(sum(${cards.quantity}), 0)`,
      cardCount: sql<number>`count(*)`,
      costBasisCents: sql<number>`coalesce(sum(${cards.costBasisCents} * ${cards.quantity}), 0)`,
      marketValueCents: sql<number>`coalesce(sum(${cards.marketValueCents} * ${cards.quantity}), 0)`,
      trackedCostBasisCents: sql<number>`coalesce(sum(case when ${cards.costBasisSource} != 'unknown' or ${cards.costBasisCents} > 0 then ${cards.costBasisCents} * ${cards.quantity} else 0 end), 0)`,
      trackedMarketValueCents: sql<number>`coalesce(sum(case when ${cards.costBasisSource} != 'unknown' or ${cards.costBasisCents} > 0 then ${cards.marketValueCents} * ${cards.quantity} else 0 end), 0)`,
      trackedCardCount: sql<number>`coalesce(sum(case when ${cards.costBasisSource} != 'unknown' or ${cards.costBasisCents} > 0 then 1 else 0 end), 0)`,
      untrackedCostCardCount: sql<number>`coalesce(sum(case when ${cards.costBasisSource} = 'unknown' and ${cards.costBasisCents} <= 0 then 1 else 0 end), 0)`,
    })
    .from(cards)
    .where(whereClause)
    .groupBy(cards.category)
    .all();

  const byCategory: Record<CardCategory, CategoryBreakdown> = {};
  for (const cat of activeCategories ?? []) {
    byCategory[cat] = {
      category: cat,
      cardCount: 0,
      totalQuantity: 0,
      costBasisCents: 0,
      marketValueCents: 0,
      gainLossCents: 0,
    };
  }

  let uniqueCards = 0;
  let totalQuantity = 0;
  let totalCostBasisCents = 0;
  let totalMarketValueCents = 0;
  let trackedCostBasisCents = 0;
  let trackedMarketValueCents = 0;
  let trackedCardCount = 0;
  let untrackedCostCardCount = 0;

  for (const row of rows) {
    const qty = Number(row.totalQuantity);
    const count = Number(row.cardCount);
    const cost = Number(row.costBasisCents);
    const market = Number(row.marketValueCents);
    totalQuantity += qty;
    uniqueCards += count;
    totalCostBasisCents += cost;
    totalMarketValueCents += market;
    trackedCostBasisCents += Number(row.trackedCostBasisCents);
    trackedMarketValueCents += Number(row.trackedMarketValueCents);
    trackedCardCount += Number(row.trackedCardCount);
    untrackedCostCardCount += Number(row.untrackedCostCardCount);

    byCategory[row.category] = {
      category: row.category,
      cardCount: count,
      totalQuantity: qty,
      costBasisCents: cost,
      marketValueCents: market,
      gainLossCents: market - cost,
    };
  }

  const trackedGainLossCents = trackedMarketValueCents - trackedCostBasisCents;
  const unrealizedGainLossCents = trackedGainLossCents;
  const roiPercent =
    trackedCostBasisCents > 0
      ? Number(((trackedGainLossCents / trackedCostBasisCents) * 100).toFixed(2))
      : null;

  return {
    uniqueCards,
    totalQuantity,
    totalCostBasisCents,
    totalMarketValueCents,
    unrealizedGainLossCents,
    roiPercent,
    trackedCostBasisCents,
    trackedMarketValueCents,
    trackedGainLossCents,
    trackedCardCount,
    untrackedCostCardCount,
    byCategory,
  };
}
