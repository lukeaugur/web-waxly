import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { estimateGradeValuesFromRaw } from "@/lib/gradingEv";
import { fetchGradeCompCents } from "@/lib/pricing/gradeComps";
import { parseCardAttributes } from "@/lib/validation";

export const GET = withAuth(async (_request, userId, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const db = getDb();
  const card = db
    .select()
    .from(cards)
    .where(and(eq(cards.id, id), eq(cards.userId, userId)))
    .get();

  if (!card) {
    return NextResponse.json({ error: "Card not found" }, { status: 404 });
  }

  const attrs = parseCardAttributes(card.attributes);
  const baseQuery = buildCardCompQuery({
    category: card.category,
    name: card.name,
    setName: card.setName,
    cardNumber: card.cardNumber,
    year: card.year,
    attributes: attrs,
  });

  const [psa9Res, psa10Res] = await Promise.all([
    fetchGradeCompCents(`${baseQuery} PSA 9`),
    fetchGradeCompCents(`${baseQuery} PSA 10`),
  ]);

  const fallback = estimateGradeValuesFromRaw(card.marketValueCents, card.category);

  return NextResponse.json({
    rawCents: card.marketValueCents,
    cached: psa9Res.cached && psa10Res.cached,
    psa9Cents: psa9Res.cents ?? fallback.psa9ValueCents,
    psa9Estimated: psa9Res.cents === null,
    psa9Source: psa9Res.source,
    psa9Samples: psa9Res.sampleCount,
    psa10Cents: psa10Res.cents ?? fallback.psa10ValueCents,
    psa10Estimated: psa10Res.cents === null,
    psa10Source: psa10Res.source,
    psa10Samples: psa10Res.sampleCount,
    psa9Url: getEbaySoldUrl(
      buildCardCompQuery({
        category: card.category,
        name: card.name,
        setName: card.setName,
        cardNumber: card.cardNumber,
        year: card.year,
        attributes: { ...attrs, gradeCompany: "PSA", gradeValue: "9" },
      })
    ),
    psa10Url: getEbaySoldUrl(
      buildCardCompQuery({
        category: card.category,
        name: card.name,
        setName: card.setName,
        cardNumber: card.cardNumber,
        year: card.year,
        attributes: { ...attrs, gradeCompany: "PSA", gradeValue: "10" },
      })
    ),
  });
}, "api/cards/[id]/grading-ev");
