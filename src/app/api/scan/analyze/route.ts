import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { getEffectiveSetting } from "@/lib/settings";
import { incrementFeatureUsage } from "@/lib/usageStats";
import { CATEGORIES, CONDITIONS } from "@/lib/validation";

const analyzeRequestSchema = z.object({
  imageBase64: z.string().min(20).max(7_000_000, "Image payload exceeds 5 MB limit"),
  categoryHint: z.enum(CATEGORIES).optional(),
});

const aiCardResponseSchema = z.object({
  category: z.enum(CATEGORIES).optional(),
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

function getProviderConfig(userId: string): { provider: "gemini" | "openai"; apiKey: string } | null {
  const db = getDb();
  const gemini = getEffectiveSetting(db, "gemini_api_key", userId).value;
  if (gemini) return { provider: "gemini", apiKey: gemini };
  const openai = getEffectiveSetting(db, "openai_api_key", userId).value;
  if (openai) return { provider: "openai", apiKey: openai };
  return null;
}

export const GET = withAuth(async (_request, userId) => {
  const config = getProviderConfig(userId);
  return NextResponse.json({
    aiEnabled: config !== null,
    provider: config?.provider ?? null,
  });
}, "api/scan/analyze");

const VISION_TIMEOUT_MS = 15_000;

async function callGeminiVision(
  apiKey: string,
  prompt: string,
  cleanBase64: string
): Promise<string> {
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: "image/jpeg", data: cleanBase64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: "application/json" },
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini error (${res.status})`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
}

async function callOpenAiVision(
  apiKey: string,
  prompt: string,
  cleanBase64: string
): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${cleanBase64}` } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI error (${res.status})`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "{}";
}

export const POST = withAuth(async (request, userId) => {
  const config = getProviderConfig(userId);
  if (!config) {
    return NextResponse.json(
      { error: "No GEMINI_API_KEY or OPENAI_API_KEY configured; use local OCR." },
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
    const prompt = `Identify this trading card or graded slab. Return ONLY valid JSON with keys: category ("mtg"|"pokemon"|"baseball"|"basketball"|"football"), name, setName, cardNumber, year (number or null), condition ("NM"|"LP"|"MP"|"HP"|"DMG"|"GRADED"), player, team, parallel, isRookie (boolean), gradeCompany, gradeValue. If the card is raw (not graded), also include preGrade: { centering, corners, edges, surface, estimatedGrade (e.g. "PSA 9"), summary } with brief visual condition hints.`;

    const rawJsonText =
      config.provider === "gemini"
        ? await callGeminiVision(config.apiKey, prompt, cleanBase64)
        : await callOpenAiVision(config.apiKey, prompt, cleanBase64);

    const draft = aiCardResponseSchema.parse(JSON.parse(rawJsonText));
    incrementFeatureUsage(getDb(), "card_scan_webcam", userId);
    return NextResponse.json({ draft });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Vision analysis failed" },
      { status: 502 }
    );
  }
}, "api/scan/analyze");
