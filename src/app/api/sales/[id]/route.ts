import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { sales } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { undoCardSale } from "@/lib/sales";

export const GET = withAuth(
  async (_request, userId, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const db = getDb();
    const sale = db
      .select()
      .from(sales)
      .where(and(eq(sales.id, id), eq(sales.userId, userId)))
      .get();
    if (!sale) {
      return NextResponse.json({ error: "Sale record not found" }, { status: 404 });
    }
    return NextResponse.json({ sale });
  },
  "api/sales/[id]"
);

export const DELETE = withAuth(
  async (_request, userId, context: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await context.params;
      const db = getDb();
      const owned = db
        .select({ id: sales.id })
        .from(sales)
        .where(and(eq(sales.id, id), eq(sales.userId, userId)))
        .get();
      if (!owned) {
        return NextResponse.json({ error: "Sale record not found" }, { status: 404 });
      }
      const restored = undoCardSale(db, id);
      return NextResponse.json({ ok: true, ...restored });
    } catch (error) {
      if (error instanceof Error && error.message === "SALE_NOT_FOUND") {
        return NextResponse.json({ error: "Sale record not found" }, { status: 404 });
      }
      return NextResponse.json({ error: "Failed to delete sale" }, { status: 400 });
    }
  },
  "api/sales/[id]"
);
