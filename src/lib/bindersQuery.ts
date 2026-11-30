import { and, eq, notInArray, sql } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards } from "@/db/schema";
import { NON_OWNED_STATUSES } from "./validation";

export interface BinderCollectionStats {
  qty: number;
  marketCents: number;
  costCents: number;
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
    };
  }
  return map;
}
