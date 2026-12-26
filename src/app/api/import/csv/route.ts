import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards, collections, priceSnapshots } from "@/db/schema";
import { parseJsonRequest, withAuth } from "@/lib/authContext";
import { parseCardsCsv } from "@/lib/csv";
import { computeWeightedUnitCostCents, findMatchingCard } from "@/lib/duplicates";
import { logger } from "@/lib/logger";
import { learnCardIntoCatalog } from "@/lib/setCatalog";
import { incrementFeatureUsage } from "@/lib/usageStats";
import {
  extractPromotedCardColumns,
  NON_OWNED_STATUSES,
  resolveCostBasisSource,
} from "@/lib/validation";

const csvMappingPairSchema = z.object({
  sourceHeader: z.string(),
  targetField: z.string(),
});

const csvImportRequestSchema = z.object({
  csv: z.string().min(1, "Missing csv string"),
  mergeDuplicates: z.boolean().optional(),
  columnMapping: z
    .union([z.record(z.string(), z.string()), z.array(csvMappingPairSchema)])
    .optional(),
});

export const POST = withAuth(async (request, userId) => {
  try {
    const jsonResult = await parseJsonRequest(request);
    if (!jsonResult.ok) return jsonResult.response;

    const parsed = csvImportRequestSchema.safeParse(jsonResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Missing csv string" },
        { status: 400 }
      );
    }

    if (parsed.data.csv.length > 5_000_000) {
      return NextResponse.json({ error: "CSV payload exceeds 5 MB limit" }, { status: 413 });
    }

    const mergeDuplicates = Boolean(parsed.data.mergeDuplicates);
    const { rows, errors } = parseCardsCsv(
      parsed.data.csv,
      parsed.data.columnMapping as Parameters<typeof parseCardsCsv>[1]
    );
    if (rows.length > 5000) {
      return NextResponse.json(
        { error: "CSV exceeds 5,000 row limit per import" },
        { status: 400 }
      );
    }
    const db = getDb();
    const nowMs = Date.now();
    const collectionCache = new Map<string, string>();
    for (const col of db
      .select({ id: collections.id, name: collections.name })
      .from(collections)
      .where(eq(collections.userId, userId))
      .all()) {
      collectionCache.set(col.name.trim().toLowerCase(), col.id);
    }

    const existingCards = mergeDuplicates
      ? db
          .select({
            id: cards.id,
            collectionId: cards.collectionId,
            category: cards.category,
            name: cards.name,
            setName: cards.setName,
            cardNumber: cards.cardNumber,
            condition: cards.condition,
            quantity: cards.quantity,
            costBasisCents: cards.costBasisCents,
            costBasisSource: cards.costBasisSource,
            gradeCompany: cards.gradeCompany,
            gradeValue: cards.gradeValue,
            certNumber: cards.certNumber,
            attributes: cards.attributes,
            priceLocked: cards.priceLocked,
            athCents: cards.athCents,
          })
          .from(cards)
          .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
          .all()
      : [];

    type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
    type ExistingCard = (typeof existingCards)[number];

    function resolveCollectionId(
      tx: Tx,
      collectionName: string | undefined
    ): string | null {
      const trimmed = collectionName?.trim();
      if (!trimmed) return null;

      const key = trimmed.toLowerCase();
      const cachedId = collectionCache.get(key);
      if (cachedId) return cachedId;

      const createdId = randomUUID();
      tx.insert(collections)
        .values({
          id: createdId,
          userId,
          name: trimmed,
          type: "binder",
          description: "",
          createdAt: nowMs,
        })
        .run();
      collectionCache.set(key, createdId);
      return createdId;
    }

    function tryMergeRow(
      tx: Tx,
      row: (typeof rows)[number],
      collectionId: string | null,
      candidates: ExistingCard[]
    ): boolean {
      const match = findMatchingCard(
        {
          collectionId,
          category: row.card.category,
          name: row.card.name,
          setName: row.card.setName,
          cardNumber: row.card.cardNumber,
          condition: row.card.condition,
          attributes: row.card.attributes,
        },
        candidates
      );
      if (!match) return false;

      const nextQty = match.quantity + row.card.quantity;
      const nextCostBasisCents = computeWeightedUnitCostCents(
        match.costBasisCents,
        match.quantity,
        row.card.costBasisCents,
        row.card.quantity
      );
      const nextCostBasisSource =
        match.costBasisSource === "unknown" && row.card.costBasisCents > 0
          ? resolveCostBasisSource(row.card.costBasisCents, row.card.costBasisSource)
          : match.costBasisSource;
      const shouldUpdateMarket = !match.priceLocked && row.card.marketValueCents > 0;
      const nextAthCents = shouldUpdateMarket
        ? Math.max(match.athCents ?? 0, row.card.marketValueCents)
        : (match.athCents ?? 0);

      match.quantity = nextQty;
      match.costBasisCents = nextCostBasisCents;
      match.costBasisSource = nextCostBasisSource;
      match.athCents = nextAthCents;

      tx.update(cards)
        .set({
          quantity: nextQty,
          costBasisCents: nextCostBasisCents,
          costBasisSource: nextCostBasisSource,
          ...(shouldUpdateMarket
            ? {
                marketValueCents: row.card.marketValueCents,
                athCents: nextAthCents,
              }
            : {}),
          updatedAt: nowMs,
        })
        .where(and(eq(cards.id, match.id), eq(cards.userId, userId)))
        .run();
      return true;
    }

    const summary = db.transaction((tx) => {
      let imported = 0;
      let merged = 0;

      for (const row of rows) {
        const collectionId = resolveCollectionId(tx, row.collectionName);
        if (mergeDuplicates && tryMergeRow(tx, row, collectionId, existingCards)) {
          merged++;
          continue;
        }

        const cardId = randomUUID();
        tx.insert(cards)
          .values({
            id: cardId,
            userId,
            collectionId,
            category: row.card.category,
            name: row.card.name,
            setName: row.card.setName,
            cardNumber: row.card.cardNumber,
            year: row.card.year ?? null,
            condition: row.card.condition,
            status: row.card.status,
            quantity: row.card.quantity,
            costBasisCents: row.card.costBasisCents,
            costBasisSource: resolveCostBasisSource(
              row.card.costBasisCents,
              row.card.costBasisSource
            ),
            marketValueCents: row.card.marketValueCents,
            listedPriceCents: row.card.listedPriceCents,
            athCents: row.card.marketValueCents,
            attributes: JSON.stringify(row.card.attributes ?? {}),
            ...extractPromotedCardColumns(row.card.attributes),
            notes: row.card.notes,
            createdAt: nowMs,
            updatedAt: nowMs,
          })
          .run();

        if (mergeDuplicates) {
          const promoted = extractPromotedCardColumns(row.card.attributes);
          existingCards.push({
            id: cardId,
            collectionId,
            category: row.card.category,
            name: row.card.name,
            setName: row.card.setName,
            cardNumber: row.card.cardNumber,
            condition: row.card.condition,
            quantity: row.card.quantity,
            costBasisCents: row.card.costBasisCents,
            costBasisSource: resolveCostBasisSource(
              row.card.costBasisCents,
              row.card.costBasisSource
            ),
            gradeCompany: promoted.gradeCompany,
            gradeValue: promoted.gradeValue,
            certNumber: promoted.certNumber,
            attributes: JSON.stringify(row.card.attributes ?? {}),
            priceLocked: row.card.priceLocked,
            athCents: row.card.marketValueCents,
          });
        }

        tx.insert(priceSnapshots)
          .values({
            id: randomUUID(),
            cardId,
            marketValueCents: row.card.marketValueCents,
            source: "csv",
            recordedAt: nowMs,
          })
          .run();

        imported++;
      }

      return { imported, merged };
    });

    for (const row of rows) {
      learnCardIntoCatalog(db, {
        category: row.card.category,
        setName: row.card.setName,
        year: row.card.year,
        name: row.card.name,
        cardNumber: row.card.cardNumber,
        marketValueCents: row.card.marketValueCents,
      });
    }

    incrementFeatureUsage(db, "csv_import", userId);
    return NextResponse.json({
      imported: summary.imported,
      merged: summary.merged,
      errors,
    });
  } catch (error) {
    logger.error("api/import/csv", "POST failed", error);
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}, "api/import/csv");
