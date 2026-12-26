import { NextResponse } from "next/server";
import { and, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { NON_OWNED_STATUSES } from "@/lib/cardConstants";
import { findMatchingCard } from "@/lib/duplicates";
import { isSafeExternalImageUrl, resolveCardImageCandidates } from "@/lib/images/resolver";
import { categorySlugSchema, CONDITIONS } from "@/lib/validation";

const previewItemSchema = z.object({
  id: z.string().min(1),
  category: categorySlugSchema,
  name: z.string().max(200),
  setName: z.string().max(200).optional().default(""),
  cardNumber: z.string().max(60).optional().default(""),
  condition: z.enum(CONDITIONS).optional().default("NM"),
  collectionId: z.string().nullable().optional(),
  year: z.number().int().nullable().optional(),
  imageUrl: z.string().max(1000).nullable().optional(),
});

const previewRequestSchema = z.object({
  items: z.array(previewItemSchema).max(50),
  resolveImages: z.boolean().optional().default(true),
});

export interface ScanPreviewItemResult {
  id: string;
  willMerge: boolean;
  existingQuantity: number;
  imageUrl: string | null;
}

const PREVIEW_CONCURRENCY = 4;

export const POST = withAuth(async (request, userId) => {
  const bodyResult = await parseValidatedBody(request, previewRequestSchema);
  if (!bodyResult.ok) return bodyResult.response;

  const { items, resolveImages } = bodyResult.data;
  if (items.length === 0) {
    return NextResponse.json({ previews: [] });
  }

  const db = getDb();
  const ownedCards = db
    .select({
      id: cards.id,
      collectionId: cards.collectionId,
      category: cards.category,
      name: cards.name,
      setName: cards.setName,
      cardNumber: cards.cardNumber,
      condition: cards.condition,
      quantity: cards.quantity,
      gradeCompany: cards.gradeCompany,
      gradeValue: cards.gradeValue,
      certNumber: cards.certNumber,
      attributes: cards.attributes,
    })
    .from(cards)
    .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
    .all();

  const results: ScanPreviewItemResult[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (!item) continue;

      const match = item.name.trim()
        ? findMatchingCard(
            {
              collectionId: item.collectionId ?? null,
              category: item.category,
              name: item.name,
              setName: item.setName,
              cardNumber: item.cardNumber,
              condition: item.condition,
            },
            ownedCards
          )
        : null;

      let resolvedImageUrl: string | null =
        item.imageUrl && isSafeExternalImageUrl(item.imageUrl) ? item.imageUrl : null;

      if (resolveImages && !resolvedImageUrl && item.name.trim()) {
        try {
          const imgRes = await resolveCardImageCandidates(
            db,
            userId,
            {
              category: item.category,
              name: item.name,
              setName: item.setName,
              cardNumber: item.cardNumber,
              year: item.year ?? null,
              condition: item.condition,
            },
            { includeTier2: false, limit: 1 }
          );
          const candidateUrl = imgRes.candidates[0]?.url;
          if (candidateUrl && isSafeExternalImageUrl(candidateUrl)) {
            resolvedImageUrl = candidateUrl;
          }
        } catch {
          // Best-effort artwork preview
        }
      }

      results[idx] = {
        id: item.id,
        willMerge: Boolean(match),
        existingQuantity: match?.quantity ?? 0,
        imageUrl: resolvedImageUrl,
      };
    }
  }

  const workers = Array.from(
    { length: Math.min(PREVIEW_CONCURRENCY, items.length) },
    () => worker()
  );
  await Promise.all(workers);

  return NextResponse.json({ previews: results });
}, "api/scan/preview");
