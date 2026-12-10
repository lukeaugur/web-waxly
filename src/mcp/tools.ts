import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import type { WaxlyDb } from "@/db";
import { cards, collections, priceSnapshots, sales } from "@/db/schema";
import { calculateTopMovers } from "@/lib/analytics";
import { queryBinderStats } from "@/lib/bindersQuery";
import { queryCardsPage } from "@/lib/cardsQuery";
import { findMatchingCard } from "@/lib/duplicates";
import { calculateGradingEv, estimateGradeValuesFromRaw, suggestGemRateFromCard } from "@/lib/gradingEv";
import { auditVaultHygiene } from "@/lib/hygiene";
import type { McpTokenScope } from "@/lib/mcpAuth";
import { formatCents } from "@/lib/portfolio";
import { queryPortfolioSummarySql } from "@/lib/portfolioQuery";
import { detectSellSignals } from "@/lib/sellSignals";
import { getRecentSnapshotsDays } from "@/lib/snapshots";
import {
  CARD_STATUSES,
  CONDITIONS,
  NON_OWNED_STATUSES,
  categorySlugSchema,
  createCardSchema,
  extractPromotedCardColumns,
} from "@/lib/validation";

export interface McpServerAuthContext {
  userId: string;
  scope: McpTokenScope;
}

function jsonContent(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function errorContent(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true as const,
  };
}

function requireWriteScope(auth: McpServerAuthContext) {
  if (auth.scope !== "write") {
    return errorContent("Write scope required: this MCP token is read-only.");
  }
  return null;
}

/**
 * Creates a user-scoped Waxly MCP Server instance with read and (optional) write tools.
 */
export function createWaxlyMcpServer(db: WaxlyDb, auth: McpServerAuthContext): McpServer {
  const server = new McpServer({
    name: "waxly-vault",
    version: "1.0.0",
  });

  server.registerTool(
    "search_cards",
    {
      description:
        "Search and filter cards in the user's Waxly vault. Supports full-text query, category, condition, status, binder collectionId, sort, and pagination.",
      inputSchema: z.object({
        q: z.string().optional().describe("Search query across card name, set, notes, attributes"),
        category: z.string().optional().describe("Category slug (e.g. mtg, pokemon, baseball)"),
        condition: z.enum(CONDITIONS).optional().describe("Card condition"),
        status: z.enum(CARD_STATUSES).optional().describe("Card status (vaulted, for_trade, listed, wanted, sold)"),
        collectionId: z.string().optional().describe("Binder/Box ID, or 'unassigned'"),
        sort: z.enum(["recent", "value", "gain", "name"]).optional().default("value"),
        limit: z.number().int().min(1).max(100).optional().default(25),
        offset: z.number().int().min(0).optional().default(0),
      }),
    },
    async (args) => {
      const result = queryCardsPage(db, {
        userId: auth.userId,
        q: args.q,
        category: args.category,
        condition: args.condition,
        status: args.status,
        collectionId: args.collectionId,
        sort: args.sort,
        limit: args.limit,
        offset: args.offset,
      });
      return jsonContent({
        total: result.total,
        returned: result.cards.length,
        cards: result.cards.map((c) => ({
          id: c.id,
          name: c.name,
          category: c.category,
          setName: c.setName,
          cardNumber: c.cardNumber,
          year: c.year,
          condition: c.condition,
          status: c.status,
          quantity: c.quantity,
          collectionId: c.collectionId,
          costBasisCents: c.costBasisCents,
          costBasisFormatted: formatCents(c.costBasisCents),
          marketValueCents: c.marketValueCents,
          marketValueFormatted: formatCents(c.marketValueCents),
          totalMarketValueFormatted: formatCents(c.marketValueCents * c.quantity),
          gradeCompany: c.gradeCompany,
          gradeValue: c.gradeValue,
        })),
      });
    }
  );

  server.registerTool(
    "get_portfolio_summary",
    {
      description:
        "Get total portfolio market value, cost basis, unrealized P&L, ROI%, and per-category breakdown.",
      inputSchema: z.object({}),
    },
    async () => {
      const summary = queryPortfolioSummarySql(db, auth.userId);
      return jsonContent({
        ...summary,
        totalCostBasisFormatted: formatCents(summary.totalCostBasisCents),
        totalMarketValueFormatted: formatCents(summary.totalMarketValueCents),
        unrealizedGainLossFormatted: formatCents(summary.unrealizedGainLossCents),
      });
    }
  );

  server.registerTool(
    "get_binders",
    {
      description: "List all binders, boxes, and vaults with card counts, cost basis, and market value.",
      inputSchema: z.object({}),
    },
    async () => {
      const cols = db
        .select()
        .from(collections)
        .where(eq(collections.userId, auth.userId))
        .orderBy(asc(collections.name))
        .all();
      const stats = queryBinderStats(db, auth.userId);
      return jsonContent({
        binders: cols.map((b) => {
          const s = stats[b.id] ?? { qty: 0, marketCents: 0, costCents: 0 };
          return {
            id: b.id,
            name: b.name,
            type: b.type,
            description: b.description,
            quantity: s.qty,
            marketValueCents: s.marketCents,
            marketValueFormatted: formatCents(s.marketCents),
            costBasisCents: s.costCents,
            costBasisFormatted: formatCents(s.costCents),
          };
        }),
        unassigned: stats.unassigned ?? { qty: 0, marketCents: 0, costCents: 0 },
      });
    }
  );

  server.registerTool(
    "get_vault_insights",
    {
      description:
        "Get 30-day top movers (gainers/losers), active sell signals, and vault hygiene issues (missing cost, $0 value, stale syncs).",
      inputSchema: z.object({}),
    },
    async () => {
      const ownedCards = db
        .select()
        .from(cards)
        .where(and(eq(cards.userId, auth.userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
        .orderBy(desc(cards.updatedAt))
        .all();
      const snapshots = getRecentSnapshotsDays(
        db,
        45,
        undefined,
        ownedCards.map((c) => c.id)
      );
      return jsonContent({
        topMovers: calculateTopMovers(ownedCards, snapshots, 30),
        sellSignals: detectSellSignals(ownedCards, snapshots),
        hygiene: auditVaultHygiene(ownedCards),
      });
    }
  );

  server.registerTool(
    "build_trade_bundle",
    {
      description:
        "Select a greedy bundle of the user's 'for_trade' cards that approximates a target trade value in cents.",
      inputSchema: z.object({
        targetCents: z.number().int().min(100).describe("Target trade value in integer cents (e.g. 25000 for $250)"),
        category: z.string().optional().describe("Optional category filter"),
        maxCards: z.number().int().min(1).max(50).optional().default(12),
      }),
    },
    async ({ targetCents, category, maxCards }) => {
      const filters = [eq(cards.userId, auth.userId), eq(cards.status, "for_trade")];
      if (category && categorySlugSchema.safeParse(category).success) {
        filters.push(eq(cards.category, category.toLowerCase()));
      }
      const tradeCards = db
        .select()
        .from(cards)
        .where(and(...filters))
        .orderBy(desc(cards.marketValueCents))
        .all();

      const bundle: Array<{
        id: string;
        name: string;
        setName: string;
        condition: string;
        unitValueCents: number;
        bundleQty: number;
        subtotalCents: number;
      }> = [];
      let totalCents = 0;

      for (const card of tradeCards) {
        if (bundle.length >= maxCards) break;
        if (card.marketValueCents <= 0 || card.quantity <= 0) continue;
        let used = 0;
        while (
          used < card.quantity &&
          totalCents + card.marketValueCents <= Math.round(targetCents * 1.1)
        ) {
          totalCents += card.marketValueCents;
          used += 1;
        }
        if (used > 0) {
          bundle.push({
            id: card.id,
            name: card.name,
            setName: card.setName,
            condition: card.condition,
            unitValueCents: card.marketValueCents,
            bundleQty: used,
            subtotalCents: card.marketValueCents * used,
          });
        }
        if (totalCents >= targetCents) break;
      }

      return jsonContent({
        targetCents,
        targetFormatted: formatCents(targetCents),
        bundleTotalCents: totalCents,
        bundleTotalFormatted: formatCents(totalCents),
        deltaCents: totalCents - targetCents,
        items: bundle,
      });
    }
  );

  server.registerTool(
    "estimate_grading_ev",
    {
      description: "Estimate Grading Expected Value (EV) for a card in the vault by cardId.",
      inputSchema: z.object({
        cardId: z.string().min(1).describe("Card ID from search_cards"),
        gradingFeeCents: z.number().int().min(0).optional().default(2500),
        shippingInsuranceCents: z.number().int().min(0).optional().default(1500),
        sellingFeePercent: z.number().min(0).max(50).optional().default(13),
      }),
    },
    async ({ cardId, gradingFeeCents, shippingInsuranceCents, sellingFeePercent }) => {
      const card = db
        .select()
        .from(cards)
        .where(and(eq(cards.id, cardId), eq(cards.userId, auth.userId)))
        .get();
      if (!card) {
        return errorContent(`Card "${cardId}" not found.`);
      }
      const estimates = estimateGradeValuesFromRaw(card.marketValueCents, card.category);
      const gemRatePercent = suggestGemRateFromCard({ condition: card.condition });
      const ev = calculateGradingEv({
        rawValueCents: card.marketValueCents,
        psa9ValueCents: estimates.psa9ValueCents,
        psa10ValueCents: estimates.psa10ValueCents,
        gradingFeeCents,
        shippingInsuranceCents,
        gemRatePercent,
        sellingFeePercent,
      });
      return jsonContent({
        cardId: card.id,
        name: card.name,
        rawValueFormatted: formatCents(card.marketValueCents),
        estimatedPsa9Formatted: formatCents(estimates.psa9ValueCents),
        estimatedPsa10Formatted: formatCents(estimates.psa10ValueCents),
        suggestedGemRatePercent: gemRatePercent,
        ...ev,
        expectedGainFormatted: formatCents(ev.expectedGainCents),
      });
    }
  );

  server.registerTool(
    "upsert_card",
    {
      description:
        "Add a card to the vault (or increment quantity if an identical owned card already exists in the same binder and condition). Requires write scope.",
      inputSchema: z.object({
        category: z.string().min(1).describe("Category slug (e.g. mtg, pokemon, baseball)"),
        name: z.string().min(1).describe("Card name"),
        setName: z.string().optional().default(""),
        cardNumber: z.string().optional().default(""),
        year: z.number().int().min(1900).max(2100).nullable().optional(),
        condition: z.enum(CONDITIONS).optional().default("NM"),
        status: z.enum(CARD_STATUSES).optional().default("vaulted"),
        quantity: z.number().int().min(1).max(10000).optional().default(1),
        costBasisCents: z.number().int().min(0).optional().default(0),
        marketValueCents: z.number().int().min(0).optional().default(0),
        collectionId: z.string().nullable().optional().default(null),
        notes: z.string().optional().default(""),
      }),
    },
    async (args) => {
      const denied = requireWriteScope(auth);
      if (denied) return denied;

      const parsed = createCardSchema.safeParse(args);
      if (!parsed.success) {
        return errorContent(`Validation failed: ${parsed.error.message}`);
      }
      const data = parsed.data;
      const now = Date.now();

      if (data.status !== "wanted" && data.status !== "sold") {
        const candidates = db
          .select()
          .from(cards)
          .where(
            and(
              eq(cards.userId, auth.userId),
              eq(cards.category, data.category),
              notInArray(cards.status, [...NON_OWNED_STATUSES])
            )
          )
          .all();
        const duplicate = findMatchingCard(
          {
            collectionId: data.collectionId ?? null,
            category: data.category,
            name: data.name,
            setName: data.setName,
            cardNumber: data.cardNumber,
            condition: data.condition,
          },
          candidates
        );
        if (duplicate) {
          const updated = db
            .update(cards)
            .set({ quantity: duplicate.quantity + data.quantity, updatedAt: now })
            .where(and(eq(cards.id, duplicate.id), eq(cards.userId, auth.userId)))
            .returning()
            .get();
          return jsonContent({ merged: true, card: updated });
        }
      }

      const id = randomUUID();
      const newCard = {
        id,
        userId: auth.userId,
        collectionId: data.collectionId ?? null,
        category: data.category,
        name: data.name,
        setName: data.setName,
        cardNumber: data.cardNumber,
        year: data.year ?? null,
        condition: data.condition,
        status: data.status,
        quantity: data.quantity,
        costBasisCents: data.costBasisCents,
        marketValueCents: data.marketValueCents,
        athCents: data.marketValueCents,
        priceLocked: data.priceLocked,
        attributes: JSON.stringify(data.attributes ?? {}),
        ...extractPromotedCardColumns(data.attributes),
        notes: data.notes,
        createdAt: now,
        updatedAt: now,
      };

      db.transaction((tx) => {
        tx.insert(cards).values(newCard).run();
        tx.insert(priceSnapshots)
          .values({
            id: randomUUID(),
            cardId: id,
            marketValueCents: data.marketValueCents,
            source: "manual",
            recordedAt: now,
          })
          .run();
      });

      return jsonContent({ merged: false, card: newCard });
    }
  );

  server.registerTool(
    "update_card",
    {
      description: "Update a card's status, condition, binder collectionId, quantity, or notes. Requires write scope.",
      inputSchema: z.object({
        cardId: z.string().min(1),
        status: z.enum(CARD_STATUSES).optional(),
        condition: z.enum(CONDITIONS).optional(),
        collectionId: z.string().nullable().optional(),
        quantity: z.number().int().min(1).max(100000).optional(),
        notes: z.string().max(1000).optional(),
      }),
    },
    async ({ cardId, status, condition, collectionId, quantity, notes }) => {
      const denied = requireWriteScope(auth);
      if (denied) return denied;

      const existing = db
        .select()
        .from(cards)
        .where(and(eq(cards.id, cardId), eq(cards.userId, auth.userId)))
        .get();
      if (!existing) {
        return errorContent(`Card "${cardId}" not found.`);
      }

      const updated = db
        .update(cards)
        .set({
          ...(status !== undefined ? { status } : {}),
          ...(condition !== undefined ? { condition } : {}),
          ...(collectionId !== undefined ? { collectionId } : {}),
          ...(quantity !== undefined ? { quantity } : {}),
          ...(notes !== undefined ? { notes } : {}),
          updatedAt: Date.now(),
        })
        .where(and(eq(cards.id, cardId), eq(cards.userId, auth.userId)))
        .returning()
        .get();

      return jsonContent({ card: updated });
    }
  );

  server.registerTool(
    "log_sale",
    {
      description: "Record a sale for a card in the vault and decrement quantity or mark it sold. Requires write scope.",
      inputSchema: z.object({
        cardId: z.string().min(1),
        quantity: z.number().int().min(1),
        salePriceCents: z.number().int().min(0),
        feesCents: z.number().int().min(0).optional().default(0),
        shippingCents: z.number().int().min(0).optional().default(0),
        platform: z.string().max(80).optional().default("Other"),
        notes: z.string().max(500).optional().default(""),
      }),
    },
    async ({ cardId, quantity, salePriceCents, feesCents, shippingCents, platform, notes }) => {
      const denied = requireWriteScope(auth);
      if (denied) return denied;

      const card = db
        .select()
        .from(cards)
        .where(and(eq(cards.id, cardId), eq(cards.userId, auth.userId)))
        .get();
      if (!card) {
        return errorContent(`Card "${cardId}" not found.`);
      }
      if (quantity > card.quantity) {
        return errorContent(`Cannot sell ${quantity} units; only ${card.quantity} available.`);
      }

      const now = Date.now();
      const saleId = randomUUID();
      const remaining = card.quantity - quantity;

      db.transaction((tx) => {
        tx.insert(sales)
          .values({
            id: saleId,
            userId: auth.userId,
            cardId: card.id,
            cardName: card.name,
            category: card.category,
            setName: card.setName,
            quantity,
            costBasisCents: card.costBasisCents,
            salePriceCents,
            feesCents,
            shippingCents,
            platform,
            notes,
            soldAt: now,
          })
          .run();

        if (remaining > 0) {
          tx.update(cards)
            .set({ quantity: remaining, updatedAt: now })
            .where(and(eq(cards.id, card.id), eq(cards.userId, auth.userId)))
            .run();
        } else {
          tx.update(cards)
            .set({ status: "sold", quantity: 1, updatedAt: now })
            .where(and(eq(cards.id, card.id), eq(cards.userId, auth.userId)))
            .run();
        }
      });

      return jsonContent({
        saleId,
        cardId: card.id,
        soldQuantity: quantity,
        remainingQuantity: remaining,
        salePriceFormatted: formatCents(salePriceCents),
      });
    }
  );

  return server;
}
