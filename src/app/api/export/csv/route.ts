import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { NON_OWNED_STATUSES } from "@/lib/cardConstants";
import { CSV_FIELDS, cardsToCsv, type CsvExportColumn } from "@/lib/csv";

const validFieldKeys = new Set(CSV_FIELDS.map((f) => f.key));

const exportColumnsSchema = z
  .array(
    z.object({
      key: z.string().refine((k) => validFieldKeys.has(k as CsvExportColumn["key"]), {
        message: "Invalid CSV column key",
      }),
      header: z.string().trim().min(1).max(120),
    })
  )
  .min(1)
  .max(CSV_FIELDS.length);

export const GET = withAuth(async (request, userId) => {
  const url = new URL(request.url);
  const includeSold = url.searchParams.get("includeSold") === "true";
  const rawColumns = url.searchParams.get("columns");

  let customColumns: CsvExportColumn[] | undefined;
  if (rawColumns) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawColumns);
    } catch {
      return NextResponse.json({ error: "Invalid columns JSON" }, { status: 400 });
    }
    const parsed = exportColumnsSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid columns specification" }, { status: 400 });
    }
    customColumns = parsed.data as CsvExportColumn[];
  }

  const db = getDb();
  const cardRows = db
    .select()
    .from(cards)
    .where(
      includeSold
        ? eq(cards.userId, userId)
        : and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES]))
    )
    .orderBy(desc(cards.updatedAt))
    .all();

  const userCollections = db
    .select({ id: collections.id, name: collections.name })
    .from(collections)
    .where(eq(collections.userId, userId))
    .orderBy(asc(collections.name))
    .all();

  const collectionNamesById: Record<string, string> = {};
  for (const col of userCollections) {
    collectionNamesById[col.id] = col.name;
  }

  const csv = cardsToCsv(cardRows, collectionNamesById, customColumns);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const suffix = includeSold ? "-with-sold" : "";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="waxly-collection${suffix}-${dateStamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}, "api/export/csv");
