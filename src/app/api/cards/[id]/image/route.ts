import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { isSafeExternalImageUrl, resolveCardImageCandidates } from "@/lib/images/resolver";
import { logger } from "@/lib/logger";
import { removeCardPhotoFiles } from "@/lib/photos";
import { extractPromotedCardColumns, parseCardAttributes, type CardCategory } from "@/lib/validation";

const updateCardImageSchema = z.object({
  imageUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => isSafeExternalImageUrl(v), "Enter a valid public https:// image URL")
    .nullable(),
});

export const GET = withAuth(
  async (request, userId, context: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await context.params;
      const db = getDb();
      const card = db
        .select()
        .from(cards)
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .get();

      if (!card) {
        return NextResponse.json({ error: "Card not found" }, { status: 404 });
      }

      const url = new URL(request.url);
      const tier2Param = url.searchParams.get("tier2");
      const includeTier2 =
        tier2Param === "0" ? false : tier2Param === "1" ? true : undefined;

      const attrs = parseCardAttributes(card.attributes);
      const result = await resolveCardImageCandidates(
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
            card.gradeCompany ?? (typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null),
          gradeValue:
            card.gradeValue ?? (typeof attrs.gradeValue === "string" ? attrs.gradeValue : null),
          parallel: typeof attrs.parallel === "string" ? attrs.parallel : null,
          variation: typeof attrs.variation === "string" ? attrs.variation : null,
          subset: typeof attrs.subset === "string" ? attrs.subset : null,
          serialNumber: typeof attrs.serialNumber === "string" ? attrs.serialNumber : null,
          isRookie: Boolean(attrs.isRookie),
          language: typeof attrs.language === "string" ? attrs.language : null,
        },
        { includeTier2 }
      );

      return NextResponse.json(result);
    } catch (error) {
      logger.error("api/cards/[id]/image", "GET failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      return NextResponse.json({ error: "Failed to resolve card images" }, { status: 500 });
    }
  },
  "api/cards/[id]/image"
);

export const PATCH = withAuth(
  async (request, userId, context: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await context.params;
      const parsed = await parseValidatedBody(request, updateCardImageSchema);
      if ("response" in parsed) return parsed.response;

      const db = getDb();
      const existing = db
        .select()
        .from(cards)
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .get();

      if (!existing) {
        return NextResponse.json({ error: "Card not found" }, { status: 404 });
      }

      const attrs = parseCardAttributes(existing.attributes);
      if (parsed.data.imageUrl) {
        attrs.imageUrl = parsed.data.imageUrl;
      } else {
        delete attrs.imageUrl;
      }
      delete attrs.imageReviewNeeded;
      delete attrs.imageBestConfidence;

      // Clean up any legacy local photo file when switching to an external URL or clearing
      removeCardPhotoFiles(id);

      db.update(cards)
        .set({
          attributes: JSON.stringify(attrs),
          ...extractPromotedCardColumns(attrs),
          updatedAt: Date.now(),
        })
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .run();

      const updated = db
        .select()
        .from(cards)
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .get();

      return NextResponse.json({ imageUrl: parsed.data.imageUrl, card: updated });
    } catch (error) {
      logger.error("api/cards/[id]/image", "PATCH failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      return NextResponse.json({ error: "Failed to update card image" }, { status: 500 });
    }
  },
  "api/cards/[id]/image"
);
