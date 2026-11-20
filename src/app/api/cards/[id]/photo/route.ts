import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { logger } from "@/lib/logger";
import { parseCardAttributes } from "@/lib/validation";

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function sanitizeCardId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "");
}

function findCardPhotoFile(safeId: string): { filePath: string; ext: string } | null {
  if (!safeId || !fs.existsSync(UPLOAD_DIR)) return null;
  for (const ext of Object.keys(EXT_TO_MIME)) {
    const candidate = path.join(UPLOAD_DIR, `${safeId}.${ext}`);
    if (fs.existsSync(candidate)) {
      return { filePath: candidate, ext };
    }
  }
  return null;
}

function removeExistingCardPhotos(safeId: string) {
  if (!safeId || !fs.existsSync(UPLOAD_DIR)) return;
  for (const ext of Object.keys(EXT_TO_MIME)) {
    const candidate = path.join(UPLOAD_DIR, `${safeId}.${ext}`);
    if (fs.existsSync(candidate)) {
      fs.unlinkSync(candidate);
    }
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const safeId = sanitizeCardId(id);
  const found = findCardPhotoFile(safeId);
  if (!found) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const buffer = fs.readFileSync(/*turbopackIgnore: true*/ found.filePath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": EXT_TO_MIME[found.ext] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const safeId = sanitizeCardId(id);
    if (!safeId) {
      return NextResponse.json({ error: "Invalid card id" }, { status: 400 });
    }

    const db = getDb();
    const existing = db.select().from(cards).where(eq(cards.id, id)).get();
    if (!existing) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing image file" }, { status: 400 });
    }

    const ext = MIME_TO_EXT[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image type. Use JPEG, PNG, or WebP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds 5 MB limit." },
        { status: 400 }
      );
    }

    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
    removeExistingCardPhotos(safeId);

    const bytes = Buffer.from(await file.arrayBuffer());
    const filePath = path.join(UPLOAD_DIR, `${safeId}.${ext}`);
    fs.writeFileSync(filePath, bytes);

    const imageUrl = `/api/cards/${encodeURIComponent(id)}/photo?v=${Date.now()}`;
    const attrs = parseCardAttributes(existing.attributes);
    const nextAttrs = { ...attrs, imageUrl };

    db.update(cards)
      .set({ attributes: JSON.stringify(nextAttrs), updatedAt: Date.now() })
      .where(eq(cards.id, id))
      .run();

    const updated = db.select().from(cards).where(eq(cards.id, id)).get();
    return NextResponse.json({ imageUrl, card: updated });
  } catch (error) {
    logger.error("api/cards/[id]/photo", "POST failed", error);
    return NextResponse.json({ error: "Failed to upload photo" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const safeId = sanitizeCardId(id);
  const db = getDb();
  const existing = db.select().from(cards).where(eq(cards.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Card not found" }, { status: 404 });
  }

  removeExistingCardPhotos(safeId);
  const attrs = parseCardAttributes(existing.attributes);
  if (typeof attrs.imageUrl === "string" && attrs.imageUrl.includes("/photo")) {
    delete attrs.imageUrl;
    db.update(cards)
      .set({ attributes: JSON.stringify(attrs), updatedAt: Date.now() })
      .where(eq(cards.id, id))
      .run();
  }

  const updated = db.select().from(cards).where(eq(cards.id, id)).get();
  return NextResponse.json({ ok: true, card: updated });
}
