import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { parseValidatedBody, withAuth } from "@/lib/authContext";
import { disambiguateCardFromWeb } from "@/lib/pricing/disambiguate";
import { categorySlugSchema } from "@/lib/validation";

const identifySchema = z.object({
  category: categorySlugSchema,
  name: z.string().trim().min(1).max(200),
  setName: z.string().trim().max(200).optional(),
  cardNumber: z.string().trim().max(60).optional(),
  year: z.number().int().min(1880).max(2100).nullable().optional(),
  visualHints: z.string().trim().max(200).optional(),
});

export const POST = withAuth(async (request, userId) => {
  const bodyResult = await parseValidatedBody(request, identifySchema);
  if (!bodyResult.ok) return bodyResult.response;

  const db = getDb();
  const result = await disambiguateCardFromWeb(db, userId, bodyResult.data);
  return NextResponse.json(result);
}, "api/pricing/identify");
