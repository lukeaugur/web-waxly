import type Database from "better-sqlite3";
import { parseCardQuery } from "../queryParser.js";
import type { PricerSaleRecord } from "../types.js";

const TCGCSV_CATEGORIES = [
  { id: 3, label: "pokemon" },
  { id: 1, label: "mtg" },
] as const;

interface TcgCsvGroup {
  groupId: number;
  name: string;
}

interface TcgCsvProduct {
  productId: number;
  name: string;
  url?: string;
}

interface TcgCsvPrice {
  productId: number;
  marketPrice?: number | null;
  midPrice?: number | null;
  subTypeName?: string;
}

async function getGroupsCached(
  db: Database.Database,
  categoryId: number,
  fetchFn: typeof fetch
): Promise<TcgCsvGroup[]> {
  const cacheKey = `tcgcsv-groups::${categoryId}`;
  const now = Date.now();
  const cached = db
    .prepare(`SELECT payload_json, fetched_at FROM comp_cache WHERE cache_key = ?`)
    .get(cacheKey) as { payload_json: string; fetched_at: number } | undefined;

  if (cached && now - cached.fetched_at < 24 * 3600 * 1000) {
    return JSON.parse(cached.payload_json) as TcgCsvGroup[];
  }

  const res = await fetchFn(`https://tcgcsv.com/tcgplayer/${categoryId}/groups`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { results?: TcgCsvGroup[] };
  const groups = (json.results ?? []).filter(
    (g): g is TcgCsvGroup => typeof g.groupId === "number" && typeof g.name === "string"
  );

  if (groups.length > 0) {
    db.prepare(
      `INSERT OR REPLACE INTO comp_cache (cache_key, query, platform, source, payload_json, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(cacheKey, `groups-${categoryId}`, "tcgplayer", "tcgcsv", JSON.stringify(groups), now);
  }
  return groups;
}

/**
 * Queries free TCGCSV (tcgcsv.com) daily TCGplayer mirrors when the query includes
 * a matching Pokémon or MTG set/group name.
 */
export async function fetchTcgCsvComps(
  db: Database.Database,
  query: string,
  limit = 10,
  fetchFn: typeof fetch = fetch
): Promise<PricerSaleRecord[]> {
  const parsed = parseCardQuery(query);
  if (parsed.tokens.length === 0) return [];
  const lowerQuery = parsed.normalized;

  for (const cat of TCGCSV_CATEGORIES) {
    const groups = await getGroupsCached(db, cat.id, fetchFn);
    // Find longest group name contained in the query (e.g. "Base Set", "151", "Foundations")
    const matchedGroup = groups
      .filter((g) => g.name.trim().length >= 3 && lowerQuery.includes(g.name.trim().toLowerCase()))
      .sort((a, b) => b.name.length - a.name.length)[0];

    if (!matchedGroup) continue;

    const [prodRes, priceRes] = await Promise.all([
      fetchFn(`https://tcgcsv.com/tcgplayer/${cat.id}/${matchedGroup.groupId}/products`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      }),
      fetchFn(`https://tcgcsv.com/tcgplayer/${cat.id}/${matchedGroup.groupId}/prices`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      }),
    ]);

    if (!prodRes.ok || !priceRes.ok) continue;

    const prodJson = (await prodRes.json()) as { results?: TcgCsvProduct[] };
    const priceJson = (await priceRes.json()) as { results?: TcgCsvPrice[] };

    const pricesByProduct = new Map<number, TcgCsvPrice>();
    for (const p of priceJson.results ?? []) {
      const prev = pricesByProduct.get(p.productId);
      if (!prev || p.subTypeName === "Normal") {
        pricesByProduct.set(p.productId, p);
      }
    }

    const groupTokens = new Set(matchedGroup.name.toLowerCase().split(/\s+/));
    const cardTokens = parsed.tokens.filter((t) => !groupTokens.has(t));
    if (cardTokens.length === 0) continue;

    const nowIso = new Date().toISOString();
    const out: PricerSaleRecord[] = [];

    for (const prod of prodJson.results ?? []) {
      const prodLower = prod.name.toLowerCase();
      if (!cardTokens.every((t) => prodLower.includes(t))) continue;

      const priceRow = pricesByProduct.get(prod.productId);
      const usd = priceRow?.marketPrice ?? priceRow?.midPrice ?? 0;
      if (!usd || usd <= 0) continue;

      out.push({
        id: `tcgcsv-${prod.productId}`,
        title: `${prod.name} — ${matchedGroup.name}`,
        price_cents: Math.round(usd * 100),
        currency: "USD",
        sold_at: nowIso,
        platform: "tcgplayer",
        grade: "Raw",
        listing_url: prod.url ?? null,
      });
      if (out.length >= limit) break;
    }

    if (out.length > 0) return out;
  }

  return [];
}
