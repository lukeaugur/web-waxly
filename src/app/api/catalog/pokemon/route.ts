import { NextResponse } from "next/server";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { searchPokemonCards } from "@/lib/pokemonCatalog";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchPokemonCards(q);
    return NextResponse.json({ results });
  } catch (err) {
    logger.error("api/catalog/pokemon", "GET failed", err);
    const message = err instanceof Error ? err.message : "Pokémon catalog lookup failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
