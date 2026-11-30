import { NextResponse } from "next/server";
import { withAuth } from "@/lib/authContext";
import { searchScryfallCards } from "@/lib/scryfall";

export const dynamic = "force-dynamic";

export const GET = withAuth(async (request) => {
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
}, "api/catalog/scryfall");
