import { NextResponse } from "next/server";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { searchScryfallCards } from "@/lib/scryfall";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchScryfallCards(q);
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scryfall lookup failed" },
      { status: 502 }
    );
  }
}
