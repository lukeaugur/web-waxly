import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { decodeImageDataUrl, preprocessCardImageForOcr } from "@/lib/ocrPreprocess";

const preprocessSchema = z.object({
  imageBase64: z.string().min(20).max(7_000_000, "Image payload exceeds 5 MB limit"),
});

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const parsed = preprocessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid image payload" }, { status: 400 });
    }

    const buf = decodeImageDataUrl(parsed.data.imageBase64);
    const zones = await preprocessCardImageForOcr(buf);
    return NextResponse.json(zones);
  } catch {
    return NextResponse.json({ error: "Failed to preprocess card image" }, { status: 400 });
  }
}
