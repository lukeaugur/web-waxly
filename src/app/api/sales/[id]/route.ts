import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { undoCardSale } from "@/lib/sales";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const restored = undoCardSale(db, id);
    return NextResponse.json({ ok: true, ...restored });
  } catch (error) {
    if (error instanceof Error && error.message === "SALE_NOT_FOUND") {
      return NextResponse.json({ error: "Sale record not found" }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to delete sale" }, { status: 400 });
  }
}
