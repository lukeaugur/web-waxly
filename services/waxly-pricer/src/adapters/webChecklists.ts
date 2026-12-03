import type Database from "better-sqlite3";
import * as cheerio from "cheerio";
import { waitForHostSlot } from "../rateLimit.js";

export interface ScrapedChecklistCard {
  number: string;
  name: string;
  rarity: string;
  estimatedCents: number;
}

export interface ScrapedChecklistResult {
  url: string;
  cached: boolean;
  setName: string;
  cards: ScrapedChecklistCard[];
}

export interface ScrapedSetSearchItem {
  name: string;
  url: string;
  source: string;
}

/** Parses SportsCardsPro search HTML to extract unique set/console checklist URLs. */
export function parseSportsCardsProSetsHtml(
  html: string,
  limit = 15,
  baseUrl = "https://www.sportscardspro.com"
): ScrapedSetSearchItem[] {
  const $ = cheerio.load(html);
  const out: ScrapedSetSearchItem[] = [];
  const seen = new Set<string>();

  $("table#games_table tbody tr, table.hoverable-rows tbody tr, tr[data-product]").each(
    (_idx, row) => {
      if (out.length >= limit) return false;
      const $row = $(row);
      const setAnchor = $row.find("td.console a, .console a").first();
      const setName = setAnchor.text().replace(/\s+/g, " ").trim();
      const href = setAnchor.attr("href")?.trim();
      if (!setName || !href) return;

      const fullUrl = href.startsWith("http")
        ? href
        : `${baseUrl}${href.startsWith("/") ? "" : "/"}${href}`;
      const key = setName.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);

      out.push({ name: setName, url: fullUrl, source: "sportscardspro" });
    }
  );

  return out;
}

/** Searches SportsCardsPro for matching set checklist URLs. */
export async function searchSetsFromSportsCardsPro(
  query: string,
  limit = 15,
  options?: { fetchFn?: typeof fetch; skipRateLimit?: boolean }
): Promise<ScrapedSetSearchItem[]> {
  const searchUrl = `https://www.sportscardspro.com/search-products?q=${encodeURIComponent(
    query
  )}&type=prices`;

  if (!options?.skipRateLimit) {
    await waitForHostSlot(searchUrl);
  }

  const doFetch = options?.fetchFn ?? fetch;
  const res = await doFetch(searchUrl, {
    headers: {
      "User-Agent": "WaxlyPricer/0.1 (self-hosted collector set search)",
      Accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(8000),
  });
  const html = await res.text();
  if (!res.ok || looksBlocked(res.status, html)) {
    return [];
  }
  return parseSportsCardsProSetsHtml(html, limit);
}

function parseUsdToCents(raw: string): number {
  const m = raw.replace(/,/g, "").match(/\$?\s*(\d+(?:\.\d{1,2})?)/);
  if (!m) return 0;
  const num = Number(m[1]);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : 0;
}

function looksBlocked(status: number, html: string): boolean {
  if (status === 403 || status === 429) return true;
  const lower = html.toLowerCase();
  return (
    lower.includes("cf-browser-verification") ||
    lower.includes("g-recaptcha") ||
    lower.includes("hcaptcha") ||
    lower.includes("verify you are human")
  );
}

/**
 * Parses checklist HTML tables (SportsCardsPro, TCDB, or generic card checklist tables)
 * into `{ number, name, rarity, estimatedCents }[]`.
 */
export function parseChecklistHtml(html: string): {
  setName: string;
  cards: ScrapedChecklistCard[];
} {
  const $ = cheerio.load(html);
  const setName =
    $("h1").first().text().replace(/\s+/g, " ").trim() ||
    $("title").first().text().split("|")[0]?.trim() ||
    "Scraped Set";

  const cards: ScrapedChecklistCard[] = [];
  const seen = new Set<string>();

  $("table tr").each((_idx, tr) => {
    const cells = $(tr).find("td");
    if (cells.length < 2) return;

    const texts = cells
      .map((_i, el) => $(el).text().replace(/\s+/g, " ").trim())
      .get();

    // Detect card number + name heuristically across common checklist layouts
    let number = "";
    let name = "";
    let rarity = "";
    let estimatedCents = 0;

    for (const txt of texts) {
      if (!txt) continue;
      if (estimatedCents === 0 && /^\$\s*\d/.test(txt)) {
        estimatedCents = parseUsdToCents(txt);
        continue;
      }
      if (!number && /^#?[A-Za-z0-9-]{1,12}$/.test(txt) && /\d/.test(txt)) {
        number = txt.replace(/^#/, "");
        continue;
      }
      if (!name && txt.length >= 2 && !/^(raw|psa|bgs|sgc|\$)/i.test(txt)) {
        name = txt;
        continue;
      }
      if (!rarity && txt.length <= 40 && !/^\$/.test(txt)) {
        rarity = txt;
      }
    }

    // Fallback for `#Number Name` combined in title cell (e.g. SportsCardsPro "Shohei Ohtani #1")
    if (name && !number) {
      const m = name.match(/^(.*?)\s+#([A-Za-z0-9-]+)$/);
      if (m) {
        name = m[1].trim();
        number = m[2];
      }
    }

    if (!name) return;
    const dedupKey = `${number.toLowerCase()}::${name.toLowerCase()}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    cards.push({ number, name, rarity, estimatedCents });
  });

  return { setName, cards };
}

const ALLOWED_CHECKLIST_ORIGINS = new Map<string, string>([
  ["sportscardspro.com", "https://sportscardspro.com"],
  ["www.sportscardspro.com", "https://www.sportscardspro.com"],
  ["pricecharting.com", "https://pricecharting.com"],
  ["www.pricecharting.com", "https://www.pricecharting.com"],
  ["tcdb.com", "https://tcdb.com"],
  ["www.tcdb.com", "https://www.tcdb.com"],
  ["tcgplayer.com", "https://tcgplayer.com"],
  ["www.tcgplayer.com", "https://www.tcgplayer.com"],
]);

function validateChecklistUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Checklist URL must use https:");
  }
  if (parsed.username || parsed.password || parsed.port) {
    throw new Error("Checklist URL must not contain credentials or custom ports");
  }
  const safeOrigin = ALLOWED_CHECKLIST_ORIGINS.get(parsed.hostname.toLowerCase());
  if (!safeOrigin) {
    throw new Error(`Disallowed checklist host: ${parsed.hostname}`);
  }
  if (
    !parsed.pathname.startsWith("/") ||
    parsed.pathname.startsWith("//") ||
    parsed.pathname.includes("..") ||
    rawUrl.includes("..") ||
    /%2e%2e/i.test(rawUrl)
  ) {
    throw new Error("Invalid checklist path");
  }
  const safeTarget = new URL(safeOrigin);
  safeTarget.pathname = parsed.pathname;
  safeTarget.search = parsed.search;
  return safeTarget;
}

/** Fetches and caches a set checklist from a public HTML URL (respecting rate limits & bot blocks). */
export async function fetchSetChecklistFromUrl(
  db: Database.Database,
  url: string,
  options?: {
    cacheTtlMs?: number;
    fetchFn?: typeof fetch;
    skipRateLimit?: boolean;
  }
): Promise<ScrapedChecklistResult> {
  const safeUrl = validateChecklistUrl(url);
  const safeUrlString = safeUrl.toString();
  const cacheTtlMs = options?.cacheTtlMs ?? 7 * 24 * 3600 * 1000;
  const nowMs = Date.now();

  const cached = db
    .prepare(`SELECT set_name, payload_json, fetched_at FROM checklist_cache WHERE url = ?`)
    .get(safeUrlString) as { set_name: string; payload_json: string; fetched_at: number } | undefined;

  if (cached && nowMs - cached.fetched_at < cacheTtlMs) {
    return {
      url: safeUrlString,
      cached: true,
      setName: cached.set_name,
      cards: JSON.parse(cached.payload_json) as ScrapedChecklistCard[],
    };
  }

  if (!options?.skipRateLimit) {
    await waitForHostSlot(safeUrlString);
  }

  const doFetch = options?.fetchFn ?? fetch;
  const res = await doFetch(safeUrlString, {
    headers: {
      "User-Agent": "WaxlyPricer/0.1 (self-hosted collector checklist parser)",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });

  const html = await res.text();
  if (!res.ok || looksBlocked(res.status, html)) {
    throw new Error(
      `Upstream checklist page unavailable or gated (HTTP ${res.status}). Export a CSV instead.`
    );
  }

  const parsed = parseChecklistHtml(html);
  if (parsed.cards.length > 0) {
    db.prepare(
      `INSERT OR REPLACE INTO checklist_cache (url, set_name, payload_json, fetched_at)
       VALUES (?, ?, ?, ?)`
    ).run(safeUrlString, parsed.setName, JSON.stringify(parsed.cards), nowMs);
  }

  return {
    url: safeUrlString,
    cached: false,
    setName: parsed.setName,
    cards: parsed.cards,
  };
}
