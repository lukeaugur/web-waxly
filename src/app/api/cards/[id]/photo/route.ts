import fs from "node:fs";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import {
  findCardPhotoFile,
  hasValidImageMagicBytes,
  MAX_PHOTO_BYTES,
  PHOTO_EXT_TO_MIME,
  PHOTO_MIME_TO_EXT,
  sanitizeCardId,
  writeCardPhotoFile,
} from "@/lib/photos";
import { extractPromotedCardColumns, parseCardAttributes } from "@/lib/validation";

export const GET = withAuth(
  async (_request, userId, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const db = getDb();
    const owned = db
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .get();
    if (!owned) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }
    const found = findCardPhotoFile(id);
    if (!found) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    let buffer: Buffer;
    try {
      buffer = fs.readFileSync(/*turbopackIgnore: true*/ found.filePath);
    } catch {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": PHOTO_EXT_TO_MIME[found.ext] ?? "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  },
  "api/cards/[id]/photo"
);

export const POST = withAuth(
  async (request, userId, context: { params: Promise<{ id: string }> }) => {
    try {
    const { id } = await context.params;
    const safeId = sanitizeCardId(id);
    if (!safeId) {
      return NextResponse.json({ error: "Invalid card id" }, { status: 400 });
    }

    const db = getDb();
    const existing = db
      .select()
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .get();
    if (!existing) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
    }
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing image file" }, { status: 400 });
    }

    const ext = PHOTO_MIME_TO_EXT[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image type. Use JPEG, PNG, or WebP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds 5 MB limit." },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageMagicBytes(bytes, ext)) {
      return NextResponse.json(
        { error: "File contents do not match declared image type." },
        { status: 400 }
      );
    }

    writeCardPhotoFile(safeId, ext, bytes);

    const imageUrl = `/api/cards/${encodeURIComponent(id)}/photo?v=${Date.now()}`;
    const attrs = parseCardAttributes(existing.attributes);
    delete attrs.imageReviewNeeded;
    delete attrs.imageBestConfidence;
    const nextAttrs = { ...attrs, imageUrl };

    db.update(cards)
      .set({
        attributes: JSON.stringify(nextAttrs),
        ...extractPromotedCardColumns(nextAttrs),
        updatedAt: Date.now(),
      })
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .run();

    const updated = db
      .select()
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)))
      .get();
    return NextResponse.json({ imageUrl, card: updated });
  } catch (error) {
    logger.error("api/cards/[id]/photo", "POST failed", error);
    return NextResponse.json({ error: "Failed to upload photo" }, { status: 500 });
  }
}, "api/cards/[id]/photo");
