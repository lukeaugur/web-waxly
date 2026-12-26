import { and, count, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards } from "@/db/schema";
import { parseCardAttributes, type CardCategory } from "@/lib/validation";
import {
  isSafeExternalImageUrl,
  resolveCardImageCandidates,
  type CardImageLookupTarget,
  type ResolveCardImagesOptions,
  type ResolveCardImagesResult,
} from "./resolver";

export interface MissingImagesBackfillOptions {
  userId: string;
  cardIds?: string[];
  batchSize?: number;
  concurrency?: number;
  minConfidenceScore?: number;
  includeTier2?: boolean;
  onProgress?: (processed: number, total: number) => void;
  shouldCancel?: () => boolean;
  resolveFn?: (
    db: WaxlyDb,
    userId: string,
    target: CardImageLookupTarget,
    options?: ResolveCardImagesOptions
  ) => Promise<ResolveCardImagesResult>;
}

export interface MissingImagesBackfillSkippedItem {
  cardId: string;
  name: string;
  reason: string;
}

export interface MissingImagesBackfillSummary {
  processed: number;
  updated: number;
  skipped: number;
  remainingMissing: number;
  skippedCards?: MissingImagesBackfillSkippedItem[];
}

const DEFAULT_BATCH_SIZE = 50;
const MAX_BATCH_SIZE = 200;
const DEFAULT_CONCURRENCY = 4;
const ID_CHUNK_SIZE = 400;
const MAX_REPORTED_SKIPPED = 100;

function missingImageFilter(userId: string) {
  return and(
    eq(cards.userId, userId),
    ne(cards.status, "sold"),
    or(isNull(cards.imageUrl), eq(cards.imageUrl, ""))
  );
}

/** Counts active (non-sold) cards owned by the user that do not yet have an imageUrl. */
export function countCardsMissingImages(db: WaxlyDb, userId: string): number {
  const row = db
    .select({ value: count() })
    .from(cards)
    .where(missingImageFilter(userId))
    .get();
  return row?.value ?? 0;
}

/**
 * Resolves Tier 1 card artwork for user-owned cards missing an `imageUrl`.
 * Never overwrites existing photos or custom image URLs.
 */
export async function runMissingImagesBackfill(
  db: WaxlyDb,
  options: MissingImagesBackfillOptions
): Promise<MissingImagesBackfillSummary> {
  const {
    userId,
    cardIds,
    batchSize = DEFAULT_BATCH_SIZE,
    concurrency = DEFAULT_CONCURRENCY,
    minConfidenceScore = 80,
    includeTier2,
    onProgress,
    shouldCancel,
    resolveFn = resolveCardImageCandidates,
  } = options;

  const isUncapped = batchSize <= 0;
  const boundedLimit = isUncapped
    ? 0
    : Math.max(1, Math.min(MAX_BATCH_SIZE, Math.trunc(batchSize)));
  const boundedConcurrency = Math.max(1, Math.min(8, Math.trunc(concurrency)));

  const baseSelect = () =>
    db.select({
      id: cards.id,
      category: cards.category,
      name: cards.name,
      setName: cards.setName,
      cardNumber: cards.cardNumber,
      year: cards.year,
      condition: cards.condition,
      gradeCompany: cards.gradeCompany,
      gradeValue: cards.gradeValue,
      attributes: cards.attributes,
    });

  let candidates: Array<{
    id: string;
    category: string;
    name: string;
    setName: string;
    cardNumber: string;
    year: number | null;
    condition: string;
    gradeCompany: string | null;
    gradeValue: string | null;
    attributes: string;
  }> = [];

  if (cardIds && cardIds.length > 0) {
    const uniqueIds = isUncapped
      ? Array.from(new Set(cardIds))
      : Array.from(new Set(cardIds)).slice(0, MAX_BATCH_SIZE);
    for (let i = 0; i < uniqueIds.length; i += ID_CHUNK_SIZE) {
      const chunk = uniqueIds.slice(i, i + ID_CHUNK_SIZE);
      const rows = baseSelect()
        .from(cards)
        .where(and(missingImageFilter(userId), inArray(cards.id, chunk)))
        .all();
      candidates.push(...rows);
    }
    if (!isUncapped) {
      candidates = candidates.slice(0, boundedLimit);
    }
  } else {
    const baseQuery = baseSelect()
      .from(cards)
      .where(missingImageFilter(userId))
      .orderBy(desc(cards.marketValueCents), desc(cards.updatedAt));
    candidates = isUncapped ? baseQuery.all() : baseQuery.limit(boundedLimit).all();
  }

  const total = candidates.length;
  onProgress?.(0, total);

  if (total === 0) {
    return {
      processed: 0,
      updated: 0,
      skipped: 0,
      remainingMissing: countCardsMissingImages(db, userId),
    };
  }

  let cursor = 0;
  let processed = 0;
  let updated = 0;
  let skipped = 0;
  let consecutiveRateLimits = 0;
  let tier2Paused = false;
  const skippedCards: MissingImagesBackfillSkippedItem[] = [];

  function pushSkipped(cardId: string, name: string, reason: string) {
    skipped += 1;
    if (skippedCards.length < MAX_REPORTED_SKIPPED) {
      skippedCards.push({ cardId, name, reason });
    }
  }

  async function worker() {
    while (cursor < candidates.length) {
      if (shouldCancel?.()) break;
      const index = cursor;
      cursor += 1;
      const card = candidates[index];
      if (!card) continue;

      try {
        const attrs = parseCardAttributes(card.attributes);
        const result = await resolveFn(
          db,
          userId,
          {
            category: card.category as CardCategory,
            name: card.name,
            setName: card.setName,
            cardNumber: card.cardNumber,
            year: card.year,
            setCode: typeof attrs.setCode === "string" ? attrs.setCode : null,
            externalId: typeof attrs.externalId === "string" ? attrs.externalId : null,
            condition: card.condition,
            gradeCompany:
              card.gradeCompany ??
              (typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null),
            gradeValue:
              card.gradeValue ?? (typeof attrs.gradeValue === "string" ? attrs.gradeValue : null),
            parallel: typeof attrs.parallel === "string" ? attrs.parallel : null,
            variation: typeof attrs.variation === "string" ? attrs.variation : null,
            subset: typeof attrs.subset === "string" ? attrs.subset : null,
            serialNumber: typeof attrs.serialNumber === "string" ? attrs.serialNumber : null,
            isRookie: Boolean(attrs.isRookie),
            language: typeof attrs.language === "string" ? attrs.language : null,
          },
          {
            includeTier2: (includeTier2 ?? true) && !tier2Paused,
            pacedTier2: true,
            onTier2RateLimit: () => {
              consecutiveRateLimits += 1;
              if (consecutiveRateLimits >= 3) {
                tier2Paused = true;
              }
            },
            limit: 1,
          }
        );

        const topCandidate = result.candidates[0];
        if (topCandidate?.source === "searxng") {
          consecutiveRateLimits = 0;
        }
        const meetsThreshold =
          topCandidate &&
          (topCandidate.confidenceScore === undefined ||
            topCandidate.confidenceScore >= minConfidenceScore);
        const topUrl = meetsThreshold ? topCandidate.url : undefined;

        if (topUrl && isSafeExternalImageUrl(topUrl)) {
          attrs.imageUrl = topUrl;
          if (!attrs.externalId && topCandidate.externalId) {
            attrs.externalId = topCandidate.externalId;
          }
          if (!attrs.setCode && topCandidate.setCode) {
            attrs.setCode = topCandidate.setCode;
          }
          delete attrs.imageReviewNeeded;
          delete attrs.imageBestConfidence;
          const writeResult = db
            .update(cards)
            .set({
              imageUrl: topUrl,
              attributes: JSON.stringify(attrs),
              updatedAt: Date.now(),
            })
            .where(and(eq(cards.id, card.id), missingImageFilter(userId)))
            .run();
          if (writeResult.changes > 0) {
            updated += 1;
          } else {
            pushSkipped(card.id, card.name, "Already updated");
          }
        } else if (!topCandidate && tier2Paused) {
          pushSkipped(card.id, card.name, "Search rate-limited — retry later");
        } else {
          const bestConfidence = topCandidate?.confidenceScore ?? 0;
          attrs.imageReviewNeeded = true;
          attrs.imageBestConfidence = bestConfidence;
          db.update(cards)
            .set({
              attributes: JSON.stringify(attrs),
              updatedAt: Date.now(),
            })
            .where(and(eq(cards.id, card.id), missingImageFilter(userId)))
            .run();
          const reason = !topCandidate
            ? "No matching image found"
            : topCandidate.url && !isSafeExternalImageUrl(topCandidate.url)
              ? "Rejected unsafe image URL"
              : `Best match ${bestConfidence}% (< ${minConfidenceScore}%)`;
          pushSkipped(card.id, card.name, reason);
        }
      } catch {
        pushSkipped(card.id, card.name, "Image lookup error");
      } finally {
        processed += 1;
        onProgress?.(processed, total);
      }
    }
  }

  const workers = Array.from({ length: Math.min(boundedConcurrency, total) }, () => worker());
  await Promise.all(workers);

  return {
    processed,
    updated,
    skipped,
    remainingMissing: countCardsMissingImages(db, userId),
    ...(skippedCards.length > 0 ? { skippedCards } : {}),
  };
}
