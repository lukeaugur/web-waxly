import { parseDollarsToCents } from "./portfolio";
import type { ScryfallApiCard } from "./scryfall";

export interface SetCardItem {
  name: string;
  cardNumber: string;
  usdCents: number | null;
  imageUrl: string | null;
}

export interface SetCompletionReport {
  setName: string;
  setCode: string;
  totalCards: number;
  ownedCount: number;
  completionPercent: number;
  estimatedMissingCostCents: number;
  missingCards: SetCardItem[];
}

export interface OwnedSetCardInput {
  name: string;
  cardNumber: string;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function computeSetCompletion(
  setName: string,
  setCode: string,
  setCards: SetCardItem[],
  ownedCards: OwnedSetCardInput[]
): SetCompletionReport {
  const ownedByNumber = new Set(
    ownedCards.map((c) => normalizeKey(c.cardNumber)).filter(Boolean)
  );
  const ownedByName = new Set(
    ownedCards.map((c) => normalizeKey(c.name)).filter(Boolean)
  );

  const missingCards: SetCardItem[] = [];
  let ownedCount = 0;
  let estimatedMissingCostCents = 0;

  for (const card of setCards) {
    const numKey = normalizeKey(card.cardNumber);
    const nameKey = normalizeKey(card.name);
    const isOwned =
      (numKey !== "" && ownedByNumber.has(numKey)) ||
      (nameKey !== "" && ownedByName.has(nameKey));

    if (isOwned) {
      ownedCount++;
    } else {
      missingCards.push(card);
      if (card.usdCents && card.usdCents > 0) {
        estimatedMissingCostCents += card.usdCents;
      }
    }
  }

  const totalCards = setCards.length;
  const completionPercent =
    totalCards > 0 ? Math.round((ownedCount / totalCards) * 100) : 0;

  return {
    setName,
    setCode,
    totalCards,
    ownedCount,
    completionPercent,
    estimatedMissingCostCents,
    missingCards,
  };
}

interface ScryfallSetItem {
  code: string;
  name: string;
}

export async function fetchMtgSetCompletion(
  setQuery: string,
  ownedCards: OwnedSetCardInput[],
  fetchFn: typeof fetch = fetch
): Promise<SetCompletionReport | null> {
  const trimmed = setQuery.trim();
  if (!trimmed) return null;

  const headers = {
    Accept: "application/json",
    "User-Agent": "Waxly/0.1 (local-first card organizer)",
  };

  const setsRes = await fetchFn("https://api.scryfall.com/sets", { headers });
  if (!setsRes.ok) {
    throw new Error(`Scryfall sets lookup failed (${setsRes.status})`);
  }
  const setsData = (await setsRes.json()) as { data?: ScryfallSetItem[] };
  const allSets = setsData.data ?? [];

  const needle = trimmed.toLowerCase();
  const matchedSet =
    allSets.find((s) => s.code.toLowerCase() === needle) ??
    allSets.find((s) => s.name.toLowerCase() === needle) ??
    allSets.find((s) => s.name.toLowerCase().includes(needle));

  if (!matchedSet) return null;

  const setCards: SetCardItem[] = [];
  let nextUrl: string | null =
    `https://api.scryfall.com/cards/search?q=${encodeURIComponent(`set:${matchedSet.code}`)}&unique=cards&order=set`;

  // Fetch up to 2 pages (350 cards) to stay fast and polite
  for (let page = 0; page < 2 && nextUrl; page++) {
    const cardsRes = await fetchFn(nextUrl, { headers });
    if (cardsRes.status === 404) break;
    if (!cardsRes.ok) {
      throw new Error(`Scryfall set cards lookup failed (${cardsRes.status})`);
    }
    const pageData = (await cardsRes.json()) as {
      data?: ScryfallApiCard[];
      has_more?: boolean;
      next_page?: string;
    };

    for (const c of pageData.data ?? []) {
      const usdCents = c.prices?.usd ? parseDollarsToCents(c.prices.usd) : null;
      const imageUrl =
        c.image_uris?.small ??
        c.image_uris?.normal ??
        c.card_faces?.[0]?.image_uris?.small ??
        null;
      setCards.push({
        name: c.name,
        cardNumber: c.collector_number,
        usdCents,
        imageUrl,
      });
    }

    nextUrl = pageData.has_more && pageData.next_page ? pageData.next_page : null;
  }

  return computeSetCompletion(matchedSet.name, matchedSet.code, setCards, ownedCards);
}
