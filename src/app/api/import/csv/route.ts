import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards, collections, priceSnapshots } from "@/db/schema";
import { parseCardsCsv } from "@/lib/csv";
import { logger } from "@/lib/logger";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { csv?: string };
    if (!body.csv || typeof body.csv !== "string") {
      return NextResponse.json({ error: "Missing csv string" }, { status: 400 });
    }

    const { rows, errors } = parseCardsCsv(body.csv);
    const db = getDb();
    const now = Date.now();
    const collectionCache = new Map<string, string>();

    const insertedIds = db.transaction((tx) => {
      const ids: string[] = [];

      for (const row of rows) {
        let collectionId: string | null = null;
        if (row.collectionName) {
          const key = row.collectionName.toLowerCase();
          if (collectionCache.has(key)) {
            collectionId = collectionCache.get(key)!;
          } else {
            const existing = tx
              .select()
              .from(collections)
              .where(eq(collections.name, row.collectionName))
              .get();
            if (existing) {
              collectionId = existing.id;
            } else {
              collectionId = randomUUID();
              tx.insert(collections)
                .values({
                  id: collectionId,
                  name: row.collectionName,
                  type: "binder",
                  description: "",
                  createdAt: now,
                })
                .run();
            }
            collectionCache.set(key, collectionId);
          }
        }

        const cardId = randomUUID();
        tx.insert(cards)
          .values({
            id: cardId,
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
            marketValueCents: row.card.marketValueCents,
            attributes: JSON.stringify(row.card.attributes ?? {}),
            notes: row.card.notes,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        tx.insert(priceSnapshots)
          .values({
            id: randomUUID(),
            cardId,
            marketValueCents: row.card.marketValueCents,
            source: "csv",
            recordedAt: now,
          })
          .run();

        ids.push(cardId);
      }

      return ids;
    });

    return NextResponse.json({
      imported: insertedIds.length,
      errors,
    });
  } catch (error) {
    logger.error("api/import/csv", "POST failed", error);
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
