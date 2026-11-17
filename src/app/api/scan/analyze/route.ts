import { NextResponse } from "next/server";
import { z } from "zod";
import { CATEGORIES, CONDITIONS } from "@/lib/validation";

const analyzeRequestSchema = z.object({
  imageBase64: z.string().min(20),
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
});

function getProvider() {
  if (process.env.GEMINI_API_KEY) return "gemini" as const;
  if (process.env.OPENAI_API_KEY) return "openai" as const;
  return null;
}

export async function GET() {
  const provider = getProvider();
  return NextResponse.json({
    aiEnabled: provider !== null,
    provider,
  });
}

export async function POST(request: Request) {
  const provider = getProvider();
  if (!provider) {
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
    const prompt = `Identify this trading card or graded slab. Return ONLY valid JSON with keys: category ("mtg"|"baseball"|"basketball"|"football"), name, setName, cardNumber, year (number or null), condition ("NM"|"LP"|"MP"|"HP"|"DMG"|"GRADED"), player, team, parallel, isRookie (boolean), gradeCompany, gradeValue.`;

    let rawJsonText = "";

    if (provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
      rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    } else {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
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
      rawJsonText = data.choices?.[0]?.message?.content ?? "{}";
    }

    const draft = aiCardResponseSchema.parse(JSON.parse(rawJsonText));
    return NextResponse.json({ draft });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Vision analysis failed" },
      { status: 502 }
    );
  }
}
