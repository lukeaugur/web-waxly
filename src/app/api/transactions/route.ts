import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import {
  queryTransactionsPage,
  queryTransactionsSummary,
  type TransactionTab,
} from "@/lib/transactionsQuery";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (request, userId) => {
  const { searchParams } = new URL(request.url);
  const rawTab = searchParams.get("tab") ?? "all";
  const tab: TransactionTab =
    rawTab === "sales" || rawTab === "purchases" ? rawTab : "all";
  const q = searchParams.get("q") ?? "";
  const limit = Number(searchParams.get("limit") || 25);
  const offset = Number(searchParams.get("offset") || 0);
  const includeSummary = searchParams.get("includeSummary") === "1";

  const db = getDb();
  const page = queryTransactionsPage(db, {
    userId,
    tab,
    q,
    limit,
    offset,
  });

  if (includeSummary) {
    const summary = queryTransactionsSummary(db, userId);
    return NextResponse.json({ ...page, ...summary });
  }

  return NextResponse.json(page);
}, "api/transactions");
