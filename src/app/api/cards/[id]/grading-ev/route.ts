import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { withAuth } from "@/lib/authContext";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { estimateGradeValuesFromRaw } from "@/lib/gradingEv";
import { fetch130PointSoldCents, fetchPsaAprCents } from "@/lib/pricing/sportsSources";
import { parseCardAttributes } from "@/lib/validation";

function medianCents(samples: number[]): number | null {
  const valid = samples.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1
    ? valid[mid]
    : Math.round((valid[mid - 1] + valid[mid]) / 2);
}

async function fetchGradeCompCents(query: string): Promise<{
  cents: number | null;
  sampleCount: number;
  source: string | null;
}> {
  const soldSamples = await fetch130PointSoldCents(query).catch(() => []);
  const soldMedian = medianCents(soldSamples);
  if (soldMedian !== null) {
    return { cents: soldMedian, sampleCount: soldSamples.length, source: "130point" };
  }

  const aprSamples = await fetchPsaAprCents(query).catch(() => []);
  const aprMedian = medianCents(aprSamples);
  if (aprMedian !== null) {
    return { cents: aprMedian, sampleCount: aprSamples.length, source: "PSA APR" };
  }

  return { cents: null, sampleCount: 0, source: null };
}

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
