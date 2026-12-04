import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { searchPokemonCards } from "@/lib/pokemonCatalog";
import { searchScryfallCards } from "@/lib/scryfall";
import { searchCatalogCards } from "@/lib/setCatalog";
import { categorySlugSchema, type CardCategory } from "@/lib/validation";

export const dynamic = "force-dynamic";

export interface ScanMatchCandidate {
  id: string;
  category: CardCategory;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  imageUrl: string | null;
  marketValueCents: number;
  source: "catalog" | "scryfall" | "pokemon";
}

export const GET = withAuth(async (request) => {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return NextResponse.json({ matches: [] });
  }

  const rawCategory = searchParams.get("category")?.trim() ?? "";
  const parsedCat = categorySlugSchema.safeParse(rawCategory);
  const category = parsedCat.success ? (parsedCat.data as CardCategory) : undefined;

  const db = getDb();
  const localRows = searchCatalogCards(db, { query, category, limit: 5 });
  const candidates: ScanMatchCandidate[] = localRows.map((row) => ({
    id: `cat:${row.id}`,
    category: row.category,
    name: row.name,
    setName: row.setName,
    cardNumber: row.cardNumber,
    year: row.year,
    imageUrl: row.imageUrl,
    marketValueCents: row.marketValueCents,
    source: "catalog",
  }));

  if (candidates.length < 5) {
    const remaining = 5 - candidates.length;
    if (!category || category === "mtg") {
      try {
        const scryfall = await searchScryfallCards(query);
        for (const item of scryfall.slice(0, remaining)) {
          candidates.push({
            id: `scryfall:${item.scryfallId}`,
            category: "mtg",
            name: item.name,
            setName: item.setName,
            cardNumber: item.cardNumber,
            year: item.year,
            imageUrl: item.imageUrl,
            marketValueCents: item.usdCents ?? item.usdFoilCents ?? 0,
            source: "scryfall",
          });
        }
      } catch {
        // Non-blocking fallback
      }
    }

    if (candidates.length < 5 && category === "pokemon") {
      try {
        const pokemon = await searchPokemonCards(query);
        for (const item of pokemon.slice(0, 5 - candidates.length)) {
          candidates.push({
            id: `pokemon:${item.pokemonId}`,
            category: "pokemon",
            name: item.name,
            setName: item.setName,
            cardNumber: item.cardNumber,
            year: item.year,
            imageUrl: item.imageUrl,
            marketValueCents: item.usdCents ?? item.usdFoilCents ?? 0,
            source: "pokemon",
          });
        }
      } catch {
        // Non-blocking fallback
      }
    }
  }

  return NextResponse.json({ matches: candidates.slice(0, 5) });
}, "api/scan/matches");
