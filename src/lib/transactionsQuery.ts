import { and, desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { buildFts5MatchQuery } from "@/db/fts";
import { cards, sales, type SaleRow } from "@/db/schema";
import { CARD_STATUS_LABELS, getCategoryLabel, type CardStatus } from "./cardConstants";
import type { SalesSummary } from "./portfolio";

export type TransactionTab = "all" | "sales" | "purchases";

export interface PurchaseRecord {
  id: string;
  name: string;
  setName: string;
  category: string;
  status: CardStatus;
  quantity: number;
  costBasisCents: number;
  marketValueCents: number;
  createdAt: number;
}

export interface UnifiedActivityRow {
  key: string;
  cardId: string | null;
  type: "purchase" | "sale";
  cardName: string;
  setName: string;
  detail: string;
  quantity: number;
  amountCents: number;
  pnlCents: number | null;
  timestamp: number;
}

export interface TransactionsSummaryResult {
  salesSummary: SalesSummary;
  totalPurchasedCostCents: number;
  totalPurchasedQty: number;
}

export interface TransactionsPageQuery {
  userId: string;
  tab?: TransactionTab;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface TransactionsPageResult {
  tab: TransactionTab;
  sales: SaleRow[];
  purchases: PurchaseRecord[];
  activity: UnifiedActivityRow[];
  counts: {
    all: number;
    sales: number;
    purchases: number;
  };
}

/**
 * Computes aggregate purchase and realized sales KPIs directly in SQLite so `/transactions`
 * never loads 5,000+ rows just to sum totals.
 */
export function queryTransactionsSummary(
  db: WaxlyDb,
  userId: string
): TransactionsSummaryResult {
  const salesAgg = db
    .select({
      totalSalesCount: sql<number>`count(*)`,
      totalQuantitySold: sql<number>`coalesce(sum(${sales.quantity}), 0)`,
      totalProceedsCents: sql<number>`coalesce(sum(${sales.salePriceCents} * ${sales.quantity}), 0)`,
      totalCostBasisCents: sql<number>`coalesce(sum(${sales.costBasisCents} * ${sales.quantity}), 0)`,
      totalFeesCents: sql<number>`coalesce(sum(max(0, coalesce(${sales.feesCents}, 0))), 0)`,
      totalShippingCents: sql<number>`coalesce(sum(max(0, coalesce(${sales.shippingCents}, 0))), 0)`,
    })
    .from(sales)
    .where(eq(sales.userId, userId))
    .get();

  const totalSalesCount = Number(salesAgg?.totalSalesCount ?? 0);
  const totalQuantitySold = Number(salesAgg?.totalQuantitySold ?? 0);
  const totalProceedsCents = Number(salesAgg?.totalProceedsCents ?? 0);
  const totalSoldCostBasisCents = Number(salesAgg?.totalCostBasisCents ?? 0);
  const totalFeesCents = Number(salesAgg?.totalFeesCents ?? 0);
  const totalShippingCents = Number(salesAgg?.totalShippingCents ?? 0);
  const netProceedsCents = totalProceedsCents - totalFeesCents - totalShippingCents;

  const salesSummary: SalesSummary = {
    totalSalesCount,
    totalQuantitySold,
    totalProceedsCents,
    totalCostBasisCents: totalSoldCostBasisCents,
    totalFeesCents,
    totalShippingCents,
    netProceedsCents,
    realizedGainLossCents: netProceedsCents - totalSoldCostBasisCents,
  };

  const purchaseAgg = db
    .select({
      activeCostCents: sql<number>`coalesce(sum(case when ${cards.status} != 'sold' then ${cards.costBasisCents} * ${cards.quantity} else 0 end), 0)`,
      activeQty: sql<number>`coalesce(sum(case when ${cards.status} != 'sold' then ${cards.quantity} else 0 end), 0)`,
    })
    .from(cards)
    .where(eq(cards.userId, userId))
    .get();

  const totalPurchasedCostCents = Number(purchaseAgg?.activeCostCents ?? 0) + totalSoldCostBasisCents;
  const totalPurchasedQty = Number(purchaseAgg?.activeQty ?? 0) + totalQuantitySold;

  return {
    salesSummary,
    totalPurchasedCostCents,
    totalPurchasedQty,
  };
}

function buildPurchaseWhere(userId: string, q: string): SQL {
  const filters: SQL[] = [eq(cards.userId, userId)];
  if (q) {
    const ftsQuery = buildFts5MatchQuery(q);
    const pattern = `%${q}%`;
    if (ftsQuery) {
      const ftsOrCategory = or(
        sql`${cards.id} IN (SELECT card_id FROM cards_fts WHERE cards_fts MATCH ${ftsQuery})`,
        like(cards.category, pattern)
      );
      if (ftsOrCategory) filters.push(ftsOrCategory);
    } else {
      const searchCond = or(
        like(cards.name, pattern),
        like(cards.setName, pattern),
        like(cards.category, pattern)
      );
      if (searchCond) filters.push(searchCond);
    }
  }
  return and(...filters)!;
}

function buildSalesWhere(userId: string, q: string): SQL {
  const filters: SQL[] = [eq(sales.userId, userId)];
  if (q) {
    const pattern = `%${q}%`;
    const searchCond = or(
      like(sales.cardName, pattern),
      like(sales.setName, pattern),
      like(sales.platform, pattern)
    );
    if (searchCond) filters.push(searchCond);
  }
  return and(...filters)!;
}

/**
 * Queries a paginated, filtered slice of transactions (sales, purchases, or unified activity)
 * plus matching tab counts so `/transactions` stays constant-memory for 5,000+ records.
 */
export function queryTransactionsPage(
  db: WaxlyDb,
  params: TransactionsPageQuery
): TransactionsPageResult {
  const tab: TransactionTab =
    params.tab === "sales" || params.tab === "purchases" ? params.tab : "all";
  const q = params.q?.trim() || "";
  const rawLimit = Number(params.limit ?? 25);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(250, Math.trunc(rawLimit)) : 25;
  const rawOffset = Number(params.offset ?? 0);
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.trunc(rawOffset) : 0;

  const purchaseWhere = buildPurchaseWhere(params.userId, q);
  const salesWhere = buildSalesWhere(params.userId, q);

  const purchasesCount = Number(
    db.select({ total: sql<number>`count(*)` }).from(cards).where(purchaseWhere).get()?.total ?? 0
  );
  const salesCount = Number(
    db.select({ total: sql<number>`count(*)` }).from(sales).where(salesWhere).get()?.total ?? 0
  );
  const counts = {
    all: purchasesCount + salesCount,
    sales: salesCount,
    purchases: purchasesCount,
  };

  if (tab === "sales") {
    const saleRows = db
      .select()
      .from(sales)
      .where(salesWhere)
      .orderBy(desc(sales.soldAt))
      .limit(limit)
      .offset(offset)
      .all();
    return { tab, sales: saleRows, purchases: [], activity: [], counts };
  }

  if (tab === "purchases") {
    const purchaseRows = db
      .select({
        id: cards.id,
        name: cards.name,
        setName: cards.setName,
        category: cards.category,
        status: cards.status,
        quantity: cards.quantity,
        costBasisCents: cards.costBasisCents,
        marketValueCents: cards.marketValueCents,
        createdAt: cards.createdAt,
      })
      .from(cards)
      .where(purchaseWhere)
      .orderBy(desc(cards.createdAt))
      .limit(limit)
      .offset(offset)
      .all();
    return { tab, sales: [], purchases: purchaseRows, activity: [], counts };
  }

  // Unified "all" activity via UNION ALL ordered by timestamp DESC
  const rawRows = db.all<{
    key: string;
    cardId: string | null;
    type: "purchase" | "sale";
    cardName: string;
    setName: string;
    categoryOrPlatform: string;
    status: string | null;
    quantity: number;
    amountCents: number;
    pnlCents: number | null;
    timestamp: number;
  }>(sql`
    SELECT * FROM (
      SELECT
        ('purchase-' || ${cards.id}) AS key,
        ${cards.id} AS cardId,
        'purchase' AS type,
        ${cards.name} AS cardName,
        ${cards.setName} AS setName,
        ${cards.category} AS categoryOrPlatform,
        ${cards.status} AS status,
        ${cards.quantity} AS quantity,
        (${cards.costBasisCents} * ${cards.quantity}) AS amountCents,
        NULL AS pnlCents,
        ${cards.createdAt} AS timestamp
      FROM ${cards}
      WHERE ${purchaseWhere}
      UNION ALL
      SELECT
        ('sale-' || ${sales.id}) AS key,
        ${sales.cardId} AS cardId,
        'sale' AS type,
        ${sales.cardName} AS cardName,
        ${sales.setName} AS setName,
        ${sales.platform} AS categoryOrPlatform,
        NULL AS status,
        ${sales.quantity} AS quantity,
        (${sales.salePriceCents} * ${sales.quantity}) AS amountCents,
        ((${sales.salePriceCents} * ${sales.quantity}) - max(0, coalesce(${sales.feesCents}, 0)) - max(0, coalesce(${sales.shippingCents}, 0)) - (${sales.costBasisCents} * ${sales.quantity})) AS pnlCents,
        ${sales.soldAt} AS timestamp
      FROM ${sales}
      WHERE ${salesWhere}
    )
    ORDER BY timestamp DESC
    LIMIT ${limit} OFFSET ${offset}
  `);

  const activity: UnifiedActivityRow[] = rawRows.map((row) => ({
    key: row.key,
    cardId: row.cardId ?? null,
    type: row.type,
    cardName: row.cardName,
    setName: row.setName ?? "",
    detail:
      row.type === "sale"
        ? row.categoryOrPlatform || "Direct Sale"
        : `${getCategoryLabel(row.categoryOrPlatform)} • ${CARD_STATUS_LABELS[(row.status as CardStatus) ?? "vaulted"] ?? row.status ?? ""}`,
    quantity: Number(row.quantity),
    amountCents: Number(row.amountCents),
    pnlCents: row.pnlCents === null || row.pnlCents === undefined ? null : Number(row.pnlCents),
    timestamp: Number(row.timestamp),
  }));

  return { tab, sales: [], purchases: [], activity, counts };
}
