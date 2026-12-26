import { fetchWithTimeout, readJsonSafe } from "./http";
import { parseDollarsToCents } from "./portfolio";

export interface PokemonApiCard {
  id: string;
  name: string;
  number: string;
  set?: {
    name?: string;
    releaseDate?: string;
  };
  images?: {
    small?: string;
    large?: string;
  };
  tcgplayer?: {
    prices?: {
      normal?: { market?: number | null };
      holofoil?: { market?: number | null };
      reverseHolofoil?: { market?: number | null };
    };
  };
}

export interface PokemonSearchMatch {
  pokemonId: string;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  imageUrl: string | null;
  usdCents: number | null;
  usdFoilCents: number | null;
}

export function mapPokemonCardToMatch(card: PokemonApiCard): PokemonSearchMatch {
  const release = card.set?.releaseDate ?? "";
  const year = release.length >= 4 ? Number(release.slice(0, 4)) : null;
  const imageUrl = card.images?.large ?? card.images?.small ?? null;

  const normalPrice = card.tcgplayer?.prices?.normal?.market;
  const foilPrice =
    card.tcgplayer?.prices?.holofoil?.market ??
    card.tcgplayer?.prices?.reverseHolofoil?.market;

  return {
    pokemonId: card.id,
    name: card.name,
    setName: card.set?.name ?? "",
    cardNumber: card.number ?? "",
    year: year && Number.isFinite(year) ? year : null,
    imageUrl,
    usdCents:
      typeof normalPrice === "number" && Number.isFinite(normalPrice)
        ? parseDollarsToCents(normalPrice)
        : null,
    usdFoilCents:
      typeof foilPrice === "number" && Number.isFinite(foilPrice)
        ? parseDollarsToCents(foilPrice)
        : null,
  };
}

export async function searchPokemonCards(
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<PokemonSearchMatch[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const sanitized = trimmed.replace(/"/g, "");
  const url = `https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(
    `name:"*${sanitized}*"`
  )}&pageSize=8&select=id,name,number,set,images,tcgplayer`;

  const res = await fetchWithTimeout(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Waxly/0.1 (local-first card organizer)",
    },
    fetchFn,
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Pokémon TCG API error (${res.status})`);
  }

  const data = await readJsonSafe<{ data?: PokemonApiCard[] }>(res);
  const rawList = Array.isArray(data?.data) ? data.data : [];
  return rawList.slice(0, 8).map(mapPokemonCardToMatch);
}
