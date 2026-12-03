import { fetchWithTimeout } from "./http";
import type { CardCondition } from "./validation";

export const JUSTTCG_CARDS_URL = "https://api.justtcg.com/v1/cards";

export class JustTcgError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "JustTcgError";
    this.status = status;
  }
}

const CONDITION_MAP: Record<CardCondition, string[]> = {
  NM: ["Near Mint", "NM"],
  LP: ["Lightly Played", "LP"],
  MP: ["Moderately Played", "MP"],
  HP: ["Heavily Played", "HP"],
  DMG: ["Damaged", "DMG"],
  GRADED: ["Near Mint", "NM"],
};

interface JustTcgVariant {
  id?: string;
  condition?: string;
  printing?: string;
  price?: number | null;
}

interface JustTcgCard {
  id?: string;
  name?: string;
  set_name?: string;
  set?: string;
  number?: string;
  variants?: JustTcgVariant[];
}

export interface JustTcgPriceResult {
  priceCents: number;
  matchedName: string;
  matchedSet: string;
  condition: string;
  printing: string;
}

export async function lookupJustTcgPrice(options: {
  apiKey: string;
  name: string;
  game?: "mtg" | "pokemon";
  setName?: string;
  cardNumber?: string;
  condition?: CardCondition;
  finish?: string;
  fetchFn?: typeof fetch;
}): Promise<JustTcgPriceResult | null> {
  const url = new URL(JUSTTCG_CARDS_URL);
  url.searchParams.set("q", options.name.trim());
  url.searchParams.set("game", options.game ?? "mtg");
  url.searchParams.set("limit", "5");
  if (options.cardNumber?.trim()) {
    url.searchParams.set("number", options.cardNumber.trim());
  }

  const res = await fetchWithTimeout(url.toString(), {
    method: "GET",
    headers: {
      "x-api-key": options.apiKey,
      Accept: "application/json",
    },
    fetchFn: options.fetchFn,
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new JustTcgError("Invalid or unauthorized JustTCG API key", res.status);
    }
    if (res.status === 429) {
      throw new JustTcgError("JustTCG rate limit reached", 429);
    }
    throw new JustTcgError(`JustTCG request failed (${res.status})`, res.status);
  }

  const payload = (await res.json()) as { data?: JustTcgCard[] };
  const cards = payload.data ?? [];
  if (cards.length === 0) return null;

  const setNeedle = options.setName?.trim().toLowerCase() ?? "";
  const card =
    (setNeedle
      ? cards.find((c) => (c.set_name || c.set || "").toLowerCase().includes(setNeedle))
      : undefined) ?? cards[0];

  const variants = (card.variants ?? []).filter(
    (v) => typeof v.price === "number" && Number.isFinite(v.price) && v.price > 0
  );
  if (variants.length === 0) return null;

  const targetConditions = CONDITION_MAP[options.condition ?? "NM"];
  const wantFoil = options.finish === "foil" || options.finish === "etched";

  const scored = variants
    .map((v) => {
      let score = 0;
      const cond = (v.condition ?? "").toLowerCase();
      const print = (v.printing ?? "").toLowerCase();
      if (targetConditions.some((c) => cond.includes(c.toLowerCase()))) score += 10;
      if (wantFoil ? print.includes("foil") : !print.includes("foil")) score += 5;
      return { v, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0]?.v;
  if (!best || typeof best.price !== "number") return null;

  return {
    priceCents: Math.round(best.price * 100),
    matchedName: card.name || options.name,
    matchedSet: card.set_name || card.set || "",
    condition: best.condition || "Near Mint",
    printing: best.printing || "Normal",
  };
}
