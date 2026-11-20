import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { sales } from "@/db/schema";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(sales).where(eq(sales.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Sale record not found" }, { status: 404 });
  }
  db.delete(sales).where(eq(sales.id, id)).run();
  return NextResponse.json({ ok: true });
}
