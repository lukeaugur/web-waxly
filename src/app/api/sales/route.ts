import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { sales } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { calculateSalesSummary } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  const rows = db
    .select()
    .from(sales)
    .where(eq(sales.userId, userId))
    .orderBy(desc(sales.soldAt))
    .all();
  const summary = calculateSalesSummary(
    rows.map((r) => ({
      quantity: r.quantity,
      costBasisCents: r.costBasisCents,
      salePriceCents: r.salePriceCents,
    }))
  );

  return NextResponse.json({ sales: rows, summary });
}, "api/sales");
