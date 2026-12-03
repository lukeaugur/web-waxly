import type { PricerSaleRecord } from "../types.js";

const SCRYFALL_PRICER_TIMEOUT_MS = 8_000;

/** Free MTG market pricing lookup via Scryfall (with required User-Agent). */
export async function fetchScryfallComps(
  query: string,
  limit: number,
  fetchFn: typeof fetch = fetch
): Promise<PricerSaleRecord[]> {
  const url = `https://api.scryfall.com/cards/search?q=${encodeURIComponent(query)}&unique=prints`;
  const res = await fetchFn(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "WaxlyPricer/0.1 (local-first pricing sidecar)",
    },
    signal: AbortSignal.timeout(SCRYFALL_PRICER_TIMEOUT_MS),
  });

  if (!res.ok) return [];
  const json = (await res.json()) as {
    data?: Array<{
      id?: string;
      name?: string;
      set_name?: string;
      collector_number?: string;
      scryfall_uri?: string;
      prices?: { usd?: string | null; usd_foil?: string | null };
    }>;
  };

  const nowIso = new Date().toISOString();
  const out: PricerSaleRecord[] = [];

  for (const card of (json.data ?? []).slice(0, limit)) {
    const usdStr = card.prices?.usd ?? card.prices?.usd_foil;
    if (!usdStr) continue;
    const num = Number(usdStr);
    if (!Number.isFinite(num) || num <= 0) continue;

    out.push({
      id: card.id ? `scry-${card.id}` : `scry-${out.length}`,
      title: `${card.name ?? query}${card.set_name ? ` — ${card.set_name}` : ""}${
        card.collector_number ? ` #${card.collector_number}` : ""
      }`,
      price_cents: Math.round(num * 100),
      currency: "USD",
      sold_at: nowIso,
      platform: "tcgplayer",
      grade: "Raw",
      listing_url: card.scryfall_uri ?? null,
    });
  }

  return out;
}
