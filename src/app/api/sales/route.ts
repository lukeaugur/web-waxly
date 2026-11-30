import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { sales } from "@/db/schema";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { calculateSalesSummary } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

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
}
