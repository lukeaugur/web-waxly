import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { categorySlugSchema, CONDITIONS } from "@/lib/validation";
import { callVisionProvider, resolveVisionProviderConfig } from "@/lib/visionProviders";

const analyzeRequestSchema = z.object({
  imageBase64: z.string().min(20).max(7_000_000, "Image payload exceeds 5 MB limit"),
  categoryHint: categorySlugSchema.optional(),
});

const aiCardResponseSchema = z.object({
  category: categorySlugSchema.optional(),
  name: z.string().default(""),
  setName: z.string().optional(),
  cardNumber: z.string().optional(),
  year: z.number().int().nullable().optional(),
  condition: z.enum(CONDITIONS).optional(),
  player: z.string().optional(),
  team: z.string().optional(),
  parallel: z.string().optional(),
  isRookie: z.boolean().optional(),
  gradeCompany: z.string().optional(),
  gradeValue: z.string().optional(),
  preGrade: z
    .object({
      centering: z.string().optional(),
      corners: z.string().optional(),
      edges: z.string().optional(),
      surface: z.string().optional(),
      estimatedGrade: z.string().optional(),
      summary: z.string().optional(),
    })
    .optional(),
});

export const GET = withAuth(async (_request, userId) => {
  const config = resolveVisionProviderConfig(getDb(), userId);
  return NextResponse.json({
    aiEnabled: config !== null,
    provider: config?.provider.id ?? null,
    providerLabel: config?.provider.label ?? null,
  });
}, "api/scan/analyze");

function extractJsonPayload(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch?.[1]) return fencedMatch[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export const POST = withAuth(async (request, userId) => {
  const db = getDb();
  const config = resolveVisionProviderConfig(db, userId);
  if (!config) {
    return NextResponse.json(
      { error: "No Vision AI provider configured; use local OCR." },
      { status: 501 }
    );
  }

  try {
    const body = await request.json();
    const parsed = analyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid image payload" }, { status: 400 });
    }

    const cleanBase64 = parsed.data.imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const categoryHintLine = parsed.data.categoryHint
      ? ` Hint: the user selected category "${parsed.data.categoryHint}".`
      : "";
    const prompt = `Identify this trading card or graded slab.${categoryHintLine} Return ONLY valid JSON with keys: category ("mtg"|"pokemon"|"baseball"|"basketball"|"football"), name, setName, cardNumber, year (number or null), condition ("NM"|"LP"|"MP"|"HP"|"DMG"|"GRADED"), player, team, parallel, isRookie (boolean), gradeCompany, gradeValue. If the card is raw (not graded), also include preGrade: { centering, corners, edges, surface, estimatedGrade (e.g. "PSA 9"), summary } with brief visual condition hints.`;

    const rawJsonText = await callVisionProvider(config, prompt, cleanBase64);
    const cleanedJson = extractJsonPayload(rawJsonText);

    const parsedDraft = aiCardResponseSchema.parse(JSON.parse(cleanedJson));
    const draft = {
      ...parsedDraft,
      category: parsedDraft.category ?? parsed.data.categoryHint,
    };
    incrementFeatureUsage(db, "card_scan_webcam", userId);
    return NextResponse.json({ draft, provider: config.provider.id });
  } catch (err) {
    logger.error("api/scan/analyze", "Vision analysis failed", err);
    return NextResponse.json(
      { error: "Vision analysis failed. Please try again or use local OCR." },
      { status: 502 }
    );
  }
}, "api/scan/analyze");
