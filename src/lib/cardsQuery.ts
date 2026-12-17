import { and, asc, desc, eq, isNull, like, lt, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { buildFts5MatchQuery } from "@/db/fts";
import { cards, type CardRow } from "@/db/schema";
import { STALE_SYNC_THRESHOLD_MS } from "./cardConstants";
import {
  CARD_STATUSES,
  categorySlugSchema,
  CONDITIONS,
  NON_OWNED_STATUSES,
  type CardCategory,
  type CardCondition,
  type CardStatus,
} from "./validation";

export interface CardsPageQuery {
  userId?: string;
  q?: string;
  category?: string;
  condition?: string;
  status?: string;
  collectionId?: string;
  triage?: string;
  sort?: string;
  limit?: number;
  offset?: number;
}

export interface CardsPageResult {
  cards: CardRow[];
  total: number;
}

/**
 * Queries a filtered, sorted, paginated slice of `cards` plus the matching `total` count
 * so `/collection` stays constant-memory for 5,000+ card vaults.
 */
export function queryCardsPage(
  db: WaxlyDb,
  params: CardsPageQuery = {}
): CardsPageResult {
  const q = params.q?.trim() || "";
  const category = params.category?.trim() || "";
  const condition = params.condition?.trim() || "";
  const status = params.status?.trim() || "";
  const collectionId = params.collectionId?.trim() || "";
  const triage = params.triage?.trim() || "";
  const sort = params.sort?.trim() || "recent";

  const filters: SQL[] = [];

  if (params.userId) {
    filters.push(eq(cards.userId, params.userId));
  }

  if (category && category !== "all" && categorySlugSchema.safeParse(category).success) {
    filters.push(eq(cards.category, category.toLowerCase() as CardCategory));
  }
  if (condition && condition !== "all" && (CONDITIONS as readonly string[]).includes(condition)) {
    filters.push(eq(cards.condition, condition as CardCondition));
  }
  if (status && status !== "all" && (CARD_STATUSES as readonly string[]).includes(status)) {
    filters.push(eq(cards.status, status as CardStatus));
  } else if (!status || status === "all") {
    filters.push(notInArray(cards.status, [...NON_OWNED_STATUSES]));
  }

  if (collectionId === "unassigned") {
    filters.push(isNull(cards.collectionId));
  } else if (collectionId && collectionId !== "all") {
    filters.push(eq(cards.collectionId, collectionId));
  }

  if (triage === "missing_image") {
    const cond = or(isNull(cards.imageUrl), eq(cards.imageUrl, ""));
    if (cond) filters.push(cond);
  } else if (triage === "unknown_cost") {
    const cond = or(
      eq(cards.costBasisSource, "unknown"),
      and(eq(cards.costBasisCents, 0), ne(cards.costBasisSource, "pulled"))
    );
    if (cond) filters.push(cond);
  } else if (triage === "stale_sync") {
    const cutoffMs = Date.now() - STALE_SYNC_THRESHOLD_MS;
    const cond = or(isNull(cards.lastPriceSyncAt), lt(cards.lastPriceSyncAt, cutoffMs));
    if (cond) filters.push(cond);
  } else if (triage === "low_confidence") {
    filters.push(eq(cards.priceConfidence, "low"));
  }

  if (q) {
    const ftsQuery = buildFts5MatchQuery(q);
    if (ftsQuery) {
      filters.push(
        sql`${cards.id} IN (SELECT card_id FROM cards_fts WHERE cards_fts MATCH ${ftsQuery})`
      );
    } else {
      const pattern = `%${q}%`;
      const searchCond = or(
        like(cards.name, pattern),
        like(cards.setName, pattern),
        like(cards.attributes, pattern),
        like(cards.notes, pattern)
      );
      if (searchCond) filters.push(searchCond);
    }
  }

  const whereClause = filters.length > 0 ? and(...filters) : undefined;

  const countRow = db
    .select({ total: sql<number>`COUNT(*)` })
    .from(cards)
    .where(whereClause)
    .get();
  const total = Number(countRow?.total ?? 0);

  const orderByExpr =
    sort === "value"
      ? desc(sql`${cards.marketValueCents} * ${cards.quantity}`)
      : sort === "gain"
        ? desc(sql`(${cards.marketValueCents} - ${cards.costBasisCents}) * ${cards.quantity}`)
        : sort === "name"
          ? asc(cards.name)
          : desc(cards.updatedAt);

  const baseQuery = db.select().from(cards).where(whereClause).orderBy(orderByExpr);

  const limitParam = Number(params.limit ?? 0);
  const rawOffset = Number(params.offset ?? 0);
  const offsetParam = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;

  const rows =
    Number.isFinite(limitParam) && limitParam > 0
      ? baseQuery.limit(Math.min(500, Math.trunc(limitParam))).offset(offsetParam).all()
      : baseQuery.all();

  return { cards: rows, total };
}
