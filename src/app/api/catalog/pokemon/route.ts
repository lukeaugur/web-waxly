import { NextResponse } from "next/server";
import { withAuth } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { searchPokemonCards } from "@/lib/pokemonCatalog";

export const GET = withAuth(async (request) => {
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
}, "api/catalog/pokemon");
