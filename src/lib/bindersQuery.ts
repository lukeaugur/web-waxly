import { and, eq, notInArray, sql } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards } from "@/db/schema";
import { NON_OWNED_STATUSES } from "./validation";

export interface BinderCollectionStats {
  qty: number;
  marketCents: number;
  costCents: number;
  trackedMarketCents?: number;
  trackedCostCents?: number;
}

/** Aggregates active card quantity, market value, and cost basis per binder in SQL. */
export function queryBinderStats(
  db: WaxlyDb,
  userId?: string
): Record<string, BinderCollectionStats> {
  const statusFilter = notInArray(cards.status, [...NON_OWNED_STATUSES]);
  const whereClause = userId ? and(eq(cards.userId, userId), statusFilter) : statusFilter;
  const rows = db
    .select({
      collectionId: cards.collectionId,
      qty: sql<number>`coalesce(sum(${cards.quantity}), 0)`,
      marketCents: sql<number>`coalesce(sum(${cards.marketValueCents} * ${cards.quantity}), 0)`,
      costCents: sql<number>`coalesce(sum(${cards.costBasisCents} * ${cards.quantity}), 0)`,
      trackedMarketCents: sql<number>`coalesce(sum(case when ${cards.costBasisSource} != 'unknown' or ${cards.costBasisCents} > 0 then ${cards.marketValueCents} * ${cards.quantity} else 0 end), 0)`,
      trackedCostCents: sql<number>`coalesce(sum(case when ${cards.costBasisSource} != 'unknown' or ${cards.costBasisCents} > 0 then ${cards.costBasisCents} * ${cards.quantity} else 0 end), 0)`,
    })
    .from(cards)
    .where(whereClause)
    .groupBy(cards.collectionId)
    .all();

  const map: Record<string, BinderCollectionStats> = {};
  for (const row of rows) {
    const key = row.collectionId ?? "unassigned";
    map[key] = {
      qty: Number(row.qty) || 0,
      marketCents: Number(row.marketCents) || 0,
      costCents: Number(row.costCents) || 0,
      trackedMarketCents: Number(row.trackedMarketCents) || 0,
      trackedCostCents: Number(row.trackedCostCents) || 0,
    };
  }
  return map;
}
