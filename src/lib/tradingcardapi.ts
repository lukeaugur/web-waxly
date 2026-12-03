import { fetchWithTimeout } from "./http";

export const TRADINGCARDAPI_BASE_URL = "https://api.tradingcardapi.com";

export type SportsCategory = "baseball" | "basketball" | "football";

const SPORT_BY_CATEGORY: Record<SportsCategory, string> = {
  baseball: "Baseball",
  basketball: "Basketball",
  football: "Football",
};

export class TradingCardApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "TradingCardApiError";
    this.status = status;
  }
}

export interface TradingCardApiSetItem {
  externalId: string;
  setCode: string;
  name: string;
  releaseYear: number | null;
  cardCount: number;
}

export interface TradingCardApiChecklistItem {
  externalId: string;
  name: string;
  cardNumber: string;
  rarity: string;
  imageUrl: string | null;
}

function buildHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey.trim()}`,
    Accept: "application/vnd.api+json",
  };
}

function parseYear(val: unknown): number | null {
  if (typeof val === "number" && Number.isInteger(val) && val >= 1900 && val <= 2100) {
    return val;
  }
  if (typeof val === "string") {
    const m = val.match(/\b(19\d{2}|20\d{2})\b/);
    if (m) return Number.parseInt(m[1], 10);
  }
  return null;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as {
      errors?: Array<{ detail?: string; title?: string }>;
      message?: string;
      error?: string;
    };
    return (
      json.errors?.[0]?.detail ??
      json.errors?.[0]?.title ??
      json.message ??
      json.error ??
      fallback
    );
  } catch {
    return fallback;
  }
}

export async function testTradingCardApiConnection(
  apiKey: string,
  fetchFn: typeof fetch = fetch
): Promise<{ ok: true }> {
  const res = await fetchWithTimeout(
    `${TRADINGCARDAPI_BASE_URL}/v1/catalog/sets?sport=Baseball&page[size]=1`,
    { headers: buildHeaders(apiKey), fetchFn }
  );
  if (!res.ok) {
    throw new TradingCardApiError(
      await parseErrorMessage(res, `TradingCardAPI connection failed (${res.status})`),
      res.status
    );
  }
  return { ok: true };
}

export async function fetchTradingCardApiSets(
  apiKey: string,
  category: SportsCategory,
  fetchFn: typeof fetch = fetch
): Promise<TradingCardApiSetItem[]> {
  const sport = SPORT_BY_CATEGORY[category];
  const results: TradingCardApiSetItem[] = [];
  let nextUrl: string | null =
    `${TRADINGCARDAPI_BASE_URL}/v1/catalog/sets?sport=${encodeURIComponent(sport)}&page[size]=100`;
  let pages = 0;

  while (nextUrl && pages < 5) {
    pages += 1;
    const res = await fetchWithTimeout(nextUrl, { headers: buildHeaders(apiKey), fetchFn });
    if (!res.ok) {
      throw new TradingCardApiError(
        await parseErrorMessage(res, `TradingCardAPI sets directory failed (${res.status})`),
        res.status
      );
    }

    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        attributes?: {
          name?: string;
          code?: string;
          year?: number | string | null;
          release_date?: string | null;
          indexed_cards?: number;
          card_count?: number;
        };
      }>;
      links?: { next?: string | null };
    };

    for (const item of json.data ?? []) {
      const id = item.id?.trim();
      const name = item.attributes?.name?.trim();
      if (!id || !name) continue;
      results.push({
        externalId: id,
        setCode: id.toLowerCase(),
        name,
        releaseYear:
          parseYear(item.attributes?.year) ?? parseYear(item.attributes?.release_date),
        cardCount: item.attributes?.indexed_cards ?? item.attributes?.card_count ?? 0,
      });
    }

    nextUrl = json.links?.next ? json.links.next : null;
  }

  return results;
}

export async function fetchTradingCardApiChecklist(
  apiKey: string,
  setId: string,
  fetchFn: typeof fetch = fetch
): Promise<TradingCardApiChecklistItem[]> {
  const results: TradingCardApiChecklistItem[] = [];
  let nextUrl: string | null =
    `${TRADINGCARDAPI_BASE_URL}/v2/sets/${encodeURIComponent(setId)}/checklist`;
  let pages = 0;

  while (nextUrl && pages < 10) {
    pages += 1;
    const res = await fetchWithTimeout(nextUrl, { headers: buildHeaders(apiKey), fetchFn });
    if (!res.ok) {
      throw new TradingCardApiError(
        await parseErrorMessage(res, `TradingCardAPI checklist fetch failed (${res.status})`),
        res.status
      );
    }

    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        attributes?: {
          name?: string;
          number?: string | null;
          title?: string | null;
          notes?: string | null;
          image_uuid?: string | null;
        };
      }>;
      links?: { next?: string | null };
    };

    for (const item of json.data ?? []) {
      const name = item.attributes?.name?.trim();
      if (!name) continue;
      results.push({
        externalId: item.id ?? "",
        name,
        cardNumber: item.attributes?.number?.trim() ?? "",
        rarity: item.attributes?.title?.trim() ?? "",
        imageUrl: null,
      });
    }

    nextUrl = json.links?.next ? json.links.next : null;
  }

  return results;
}
