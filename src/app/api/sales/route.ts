import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { sales } from "@/db/schema";
import { calculateSalesSummary } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const rows = db.select().from(sales).orderBy(desc(sales.soldAt)).all();
  const summary = calculateSalesSummary(
    rows.map((r) => ({
      quantity: r.quantity,
      costBasisCents: r.costBasisCents,
      salePriceCents: r.salePriceCents,
    }))
  );

  return NextResponse.json({ sales: rows, summary });
}
