import type { WaxlyDb } from "@/db";
import { searchCatalogCards } from "@/lib/catalog/queries";
import { fetchWithTimeout } from "@/lib/http";
import { searchPokemonCards } from "@/lib/pokemonCatalog";
import { searchScryfallCards, type ScryfallSearchMatch } from "@/lib/scryfall";
import { getConfiguredSearxngUrl, searchWebWithSearxng } from "@/lib/webSearch";
import type { CardCategory } from "@/lib/validation";

export type ImageCandidateSource =
  | "catalog"
  | "scryfall"
  | "pokemontcg"
  | "tcgdex"
  | "lorcast"
  | "ygoprodeck"
  | "searxng";

export type ImageConfidenceTier = "high" | "medium" | "low";

export interface ImageCandidate {
  url: string;
  thumbnailUrl?: string;
  resolution?: string;
  source: ImageCandidateSource;
  sourceLabel: string;
  title: string;
  subtitle?: string;
  confidenceScore?: number;
  confidenceTier?: ImageConfidenceTier;
  externalId?: string;
  setCode?: string;
}

export interface CardImageLookupTarget {
  category: CardCategory;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  setCode?: string | null;
  externalId?: string | null;
  condition?: string | null;
  gradeCompany?: string | null;
  gradeValue?: string | null;
  parallel?: string | null;
  variation?: string | null;
  subset?: string | null;
  serialNumber?: string | null;
  isRookie?: boolean;
  language?: string | null;
}

export interface ResolveCardImagesResult {
  candidates: ImageCandidate[];
  tier2Configured: boolean;
}

export interface ResolveCardImagesOptions {
  includeTier2?: boolean;
  pacedTier2?: boolean;
  onTier2RateLimit?: () => void;
  limit?: number;
  fetchFn?: typeof fetch;
  scryfallSearchFn?: (query: string) => Promise<ScryfallSearchMatch[]>;
}

const IMAGE_LOOKUP_TIMEOUT_MS = 6_000;
const MAX_URL_LENGTH = 1000;

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /\.local$/i,
  /\.internal$/i,
];

/** Validates that an external card artwork URL is a safe public HTTPS URL. */
export function isSafeExternalImageUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
    return false;
  }

  return true;
}

interface TcgdexBriefCard {
  id: string;
  localId?: string;
  name: string;
  image?: string;
}

function normalizeCardSearchName(rawName: string): string {
  return rawName
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveLanguageCode(raw?: string | null): string {
  const code = (raw ?? "").trim().toLowerCase();
  if (/^[a-z]{2}(?:-[a-z]{2})?$/.test(code)) return code;
  return "en";
}

const SCRYFALL_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Zero-ambiguity direct image fetch when a canonical provider `externalId` is stored. */
async function resolveDirectExternalIdCandidate(
  card: CardImageLookupTarget,
  fetchFn: typeof fetch
): Promise<ImageCandidate | null> {
  const extId = (card.externalId ?? "").trim();
  if (!extId) return null;

  try {
    if (card.category === "mtg" && SCRYFALL_UUID_RE.test(extId)) {
      const res = await fetchWithTimeout(`https://api.scryfall.com/cards/${encodeURIComponent(extId)}`, {
        timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
        fetchFn,
        headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        id?: string;
        set?: string;
        name?: string;
        set_name?: string;
        collector_number?: string;
        image_uris?: { normal?: string; large?: string };
        card_faces?: Array<{ image_uris?: { normal?: string; large?: string } }>;
      };
      const rawUrl =
        data.image_uris?.normal ??
        data.image_uris?.large ??
        data.card_faces?.[0]?.image_uris?.normal;
      if (!isSafeExternalImageUrl(rawUrl)) return null;
      return {
        url: rawUrl,
        source: "scryfall",
        sourceLabel: "Scryfall",
        title: data.name || card.name,
        subtitle: [data.set_name, data.collector_number ? `#${data.collector_number}` : ""]
          .filter(Boolean)
          .join(" "),
        confidenceScore: 100,
        confidenceTier: "high",
        ...(data.id ? { externalId: data.id } : {}),
        ...(data.set ? { setCode: data.set } : {}),
      };
    }

    if (card.category === "pokemon" && /^[a-z0-9-]+$/i.test(extId) && extId.includes("-")) {
      const lang = resolveLanguageCode(card.language);
      const res = await fetchWithTimeout(
        `https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/cards/${encodeURIComponent(extId)}`,
        {
          timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
          fetchFn,
          headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
        }
      );
      if (!res.ok) return null;
      const detail = (await res.json()) as TcgdexBriefCard & { set?: { name?: string } };
      if (!detail?.image) return null;
      const candidateUrl = `${detail.image.replace(/\/+$/, "")}/high.webp`;
      if (!isSafeExternalImageUrl(candidateUrl)) return null;
      return {
        url: candidateUrl,
        source: "tcgdex",
        sourceLabel: "TCGdex",
        title: detail.name || card.name,
        subtitle: [detail.set?.name, detail.localId ? `#${detail.localId}` : ""]
          .filter(Boolean)
          .join(" "),
        confidenceScore: 100,
        confidenceTier: "high",
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function searchTcgdexImages(
  card: CardImageLookupTarget,
  fetchFn: typeof fetch
): Promise<ImageCandidate[]> {
  const name = normalizeCardSearchName(card.name);
  if (!name) return [];

  const lang = resolveLanguageCode(card.language);
  try {
    const url = `https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/cards?name=${encodeURIComponent(name)}`;
    const res = await fetchWithTimeout(url, {
      timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
      fetchFn,
      headers: { Accept: "application/json", "User-Agent": "Waxly/0.1" },
    });
    if (!res.ok) return [];

    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows)) return [];

    const out: ImageCandidate[] = [];
    for (const row of rows) {
      const item = row as TcgdexBriefCard;
      if (!item?.image) continue;
      const candidateUrl = `${item.image.replace(/\/+$/, "")}/high.webp`;
      if (!isSafeExternalImageUrl(candidateUrl)) continue;
      out.push({
        url: candidateUrl,
        source: "tcgdex",
        sourceLabel: "TCGdex",
        title: item.name || name,
        subtitle: item.localId ? `#${item.localId}` : undefined,
        ...(item.id ? { externalId: item.id } : {}),
      });
      if (out.length >= 8) break;
    }

    // Brief list entries on TCGdex sometimes omit `image`; fetch full details for top matches
    if (out.length === 0 && rows.length > 0) {
      const detailTasks = (rows.slice(0, 4) as TcgdexBriefCard[])
        .filter((item) => Boolean(item?.id))
        .map(async (item) => {
          try {
            const detailRes = await fetchWithTimeout(
              `https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/cards/${encodeURIComponent(item.id)}`,
              {
                timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
                fetchFn,
                headers: { Accept: "application/json", "User-Agent": "Waxly/0.1" },
              }
            );
            if (!detailRes.ok) return null;
            const detail = (await detailRes.json()) as TcgdexBriefCard & {
              set?: { name?: string };
            };
            if (!detail?.image) return null;
            const candidateUrl = `${detail.image.replace(/\/+$/, "")}/high.webp`;
            if (!isSafeExternalImageUrl(candidateUrl)) return null;
            return {
              url: candidateUrl,
              source: "tcgdex" as const,
              sourceLabel: "TCGdex",
              title: detail.name || name,
              subtitle: [detail.set?.name, detail.localId ? `#${detail.localId}` : ""]
                .filter(Boolean)
                .join(" "),
              ...(detail.id ? { externalId: detail.id } : {}),
            } satisfies ImageCandidate;
          } catch {
            return null;
          }
        });

      const details = await Promise.all(detailTasks);
      for (const d of details) {
        if (d) out.push(d);
      }
    }

    return out;
  } catch {
    return [];
  }
}

function scoreImageHost(
  url: string,
  options: { isGraded?: boolean; gradeCompany?: string | null } = {}
): number {
  try {
    const host = new URL(url).hostname.toLowerCase();
    // Tier 0: clean flat-scan catalog hosts
    if (
      host.endsWith(".comc.com") ||
      host === "comc.com" ||
      host.endsWith(".tcdb.com") ||
      host === "tcdb.com" ||
      host.endsWith(".sportscardspro.com") ||
      host.endsWith(".cardladder.com") ||
      host.endsWith(".beckett.com") ||
      host.endsWith(".paniniamerica.net") ||
      host.endsWith(".topps.com") ||
      host === "cards.scryfall.io" ||
      host.endsWith(".tcgdex.net")
    ) {
      return 0;
    }
    // PSA slab scans are Tier 0 only when the target card itself is graded PSA
    if (host.endsWith(".psacard.com") || host === "psacard.com") {
      return options.isGraded &&
        (options.gradeCompany ?? "").toUpperCase().includes("PSA")
        ? 0
        : 1;
    }
    // Tier 1: mixed marketplace photos (often hand-held)
    if (
      host === "i.ebayimg.com" ||
      host === "m.media-amazon.com" ||
      host === "images.pristineauction.com"
    ) {
      return 1;
    }
    if (host.includes("kronozio")) {
      return 3;
    }
    return 2;
  } catch {
    return 3;
  }
}

async function searchSearxngImages(
  db: WaxlyDb,
  userId: string,
  card: CardImageLookupTarget,
  fetchFn: typeof fetch,
  paced?: boolean,
  onRateLimit?: () => void
): Promise<ImageCandidate[]> {
  const isGraded = card.condition?.toUpperCase() === "GRADED";
  const parallel = (card.parallel ?? "").trim();
  const isBaseCard = !parallel || parallel.toLowerCase() === "base";
  const variation = (card.variation ?? "").trim();
  const subset = (card.subset ?? "").trim();
  const serialNumber = (card.serialNumber ?? "").trim();

  const parts = [
    card.year ? String(card.year) : "",
    card.setName.trim(),
    card.name.trim(),
    card.cardNumber.trim() ? `#${card.cardNumber.trim()}` : "",
    subset,
    variation,
    isGraded && card.gradeCompany ? `${card.gradeCompany} ${card.gradeValue ?? ""}`.trim() : "",
    !isGraded && parallel && !isBaseCard ? parallel : "",
    serialNumber,
    card.isRookie ? "RC" : "",
    "trading card",
    !isGraded ? "-lot -break" : "",
  ].filter(Boolean);
  const query = parts.join(" ");
  if (!query) return [];

  const hostOpts = { isGraded, gradeCompany: card.gradeCompany };

  try {
    const results = await searchWebWithSearxng(db, userId, query, {
      category: "images",
      limit: 16,
      fetchFn,
      paced,
      onRateLimit,
    });
    const out: ImageCandidate[] = [];
    for (const item of results) {
      if (!isSafeExternalImageUrl(item.imageUrl)) continue;
      const safeThumb = isSafeExternalImageUrl(item.thumbnailUrl)
        ? item.thumbnailUrl.trim()
        : undefined;
      out.push({
        url: item.imageUrl.trim(),
        ...(safeThumb ? { thumbnailUrl: safeThumb } : {}),
        ...(item.resolution ? { resolution: item.resolution } : {}),
        source: "searxng",
        sourceLabel: "SearXNG",
        title: item.title || card.name,
        subtitle: item.source || undefined,
      });
    }
    out.sort((a, b) => scoreImageHost(a.url, hostOpts) - scoreImageHost(b.url, hostOpts));
    return out.slice(0, 12);
  } catch {
    return [];
  }
}

async function searchLorcastImages(
  card: CardImageLookupTarget,
  fetchFn: typeof fetch
): Promise<ImageCandidate[]> {
  const name = normalizeCardSearchName(card.name);
  if (!name) return [];
  try {
    const url = `https://api.lorcast.com/v0/cards/search?q=${encodeURIComponent(name)}`;
    const res = await fetchWithTimeout(url, {
      timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
      fetchFn,
      headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        id?: string;
        name?: string;
        version?: string;
        collector_number?: string;
        set?: { name?: string; code?: string };
        image_uris?: { digital?: { normal?: string; large?: string } };
      }>;
    };
    const out: ImageCandidate[] = [];
    for (const item of data.results ?? []) {
      const img = item.image_uris?.digital?.normal ?? item.image_uris?.digital?.large;
      if (!isSafeExternalImageUrl(img)) continue;
      const fullName = [item.name, item.version].filter(Boolean).join(" - ");
      out.push({
        url: img,
        source: "lorcast",
        sourceLabel: "Lorcast",
        title: fullName || item.name || name,
        subtitle: [item.set?.name, item.collector_number ? `#${item.collector_number}` : ""]
          .filter(Boolean)
          .join(" "),
        ...(item.id ? { externalId: item.id } : {}),
        ...(item.set?.code ? { setCode: item.set.code } : {}),
      });
      if (out.length >= 6) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function searchYgoprodeckImages(
  card: CardImageLookupTarget,
  fetchFn: typeof fetch
): Promise<ImageCandidate[]> {
  const name = normalizeCardSearchName(card.name);
  if (!name) return [];
  try {
    const url = `https://db.ygoprodeck.com/api/v7/cardinfo.php?fname=${encodeURIComponent(name)}`;
    const res = await fetchWithTimeout(url, {
      timeoutMs: IMAGE_LOOKUP_TIMEOUT_MS,
      fetchFn,
      headers: { Accept: "application/json", "User-Agent": "Waxly/1.0" },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      data?: Array<{
        id?: number;
        name?: string;
        card_images?: Array<{ image_url?: string; image_url_small?: string }>;
        card_sets?: Array<{ set_name?: string; set_code?: string }>;
      }>;
    };
    const out: ImageCandidate[] = [];
    for (const item of data.data ?? []) {
      const img = item.card_images?.[0]?.image_url;
      if (!isSafeExternalImageUrl(img)) continue;
      const thumb = item.card_images?.[0]?.image_url_small;
      const matchingSet =
        (card.cardNumber
          ? item.card_sets?.find(
              (s) => s.set_code?.toLowerCase() === card.cardNumber.toLowerCase()
            )
          : undefined) ??
        (card.setName
          ? item.card_sets?.find((s) =>
              s.set_name?.toLowerCase().includes(card.setName.toLowerCase())
            )
          : undefined) ??
        item.card_sets?.[0];
      out.push({
        url: img,
        ...(isSafeExternalImageUrl(thumb) ? { thumbnailUrl: thumb } : {}),
        source: "ygoprodeck",
        sourceLabel: "YGOPRODeck",
        title: item.name || name,
        subtitle: [matchingSet?.set_name, matchingSet?.set_code ? `#${matchingSet.set_code}` : ""]
          .filter(Boolean)
          .join(" "),
        ...(typeof item.id === "number" ? { externalId: String(item.id) } : {}),
        ...(matchingSet?.set_code ? { setCode: matchingSet.set_code } : {}),
      });
      if (out.length >= 6) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function resolveTier1Candidates(
  db: WaxlyDb,
  userId: string,
  card: CardImageLookupTarget,
  options: {
    fetchFn: typeof fetch;
    scryfallSearchFn: (query: string) => Promise<ScryfallSearchMatch[]>;
  }
): Promise<ImageCandidate[]> {
  const candidates: ImageCandidate[] = [];

  // 1. Local catalog_cards (zero network latency)
  try {
    const localMatches = searchCatalogCards(db, {
      category: card.category,
      query: card.name,
      setName: card.setName || undefined,
      limit: 6,
    });
    for (const row of localMatches) {
      if (!isSafeExternalImageUrl(row.imageUrl)) continue;
      candidates.push({
        url: row.imageUrl.trim(),
        source: "catalog",
        sourceLabel: "Local Catalog",
        title: row.name,
        subtitle: [row.setName, row.cardNumber ? `#${row.cardNumber}` : ""].filter(Boolean).join(" "),
      });
    }
  } catch {
    // Non-fatal: continue to external Tier 1 sources
  }

  // 2. Category-specific public Tier 1 APIs
  const tier1Tasks: Promise<ImageCandidate[]>[] = [];
  const cleanName = normalizeCardSearchName(card.name) || card.name.trim();
  const normSet = card.setName.trim().toLowerCase();

  if (card.category === "mtg") {
    tier1Tasks.push(
      options
        .scryfallSearchFn(cleanName)
        .then((matches) => {
          const withImages = matches.filter((m) => isSafeExternalImageUrl(m.imageUrl));
          withImages.sort((a, b) => {
            const aMatch = normSet && a.setName.toLowerCase().includes(normSet) ? 0 : 1;
            const bMatch = normSet && b.setName.toLowerCase().includes(normSet) ? 0 : 1;
            return aMatch - bMatch;
          });
          return withImages.slice(0, 8).map((m) => ({
            url: m.imageUrl as string,
            source: "scryfall" as const,
            sourceLabel: "Scryfall",
            title: m.name,
            subtitle: [m.setName, m.cardNumber ? `#${m.cardNumber}` : ""]
              .filter(Boolean)
              .join(" "),
          }));
        })
        .catch(() => [])
    );
  } else if (card.category === "pokemon") {
    tier1Tasks.push(
      searchPokemonCards(cleanName, options.fetchFn)
        .then((matches) =>
          matches
            .filter((m) => isSafeExternalImageUrl(m.imageUrl))
            .slice(0, 6)
            .map((m) => ({
              url: m.imageUrl as string,
              source: "pokemontcg" as const,
              sourceLabel: "Pokémon TCG",
              title: m.name,
              subtitle: [m.setName, m.cardNumber ? `#${m.cardNumber}` : ""]
                .filter(Boolean)
                .join(" "),
            }))
        )
        .catch(() => [])
    );
    tier1Tasks.push(searchTcgdexImages(card, options.fetchFn));
  } else if (card.category === "lorcana") {
    tier1Tasks.push(searchLorcastImages(card, options.fetchFn));
  } else if (card.category === "yugioh") {
    tier1Tasks.push(searchYgoprodeckImages(card, options.fetchFn));
  }

  const resolvedLists = await Promise.all(tier1Tasks);
  for (const list of resolvedLists) {
    candidates.push(...list);
  }

  return candidates;
}

const SET_STOPWORDS = new Set(["the", "of", "and", "series", "set", "edition", "cards", "card"]);

function tokenizeAlphaNum(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

const SLAB_KEYWORDS_RE =
  /\b(psa\s*\d+|bgs\s*\d+(?:\.\d+)?|cgc\s*\d+(?:\.\d+)?|sgc\s*\d+|gem\s+mint|graded|slab|cert\s*#?)\b/i;

const PARALLEL_OR_VARIANT_RE =
  /\b(variation|sp|ssp|silver|cracked\s+ice|ice\s+prizm|sparkle|choice|disco|fast\s+break|red\s+white\s+blue|rwb|mosaic|refractor|hyper|pulsar|wave|scope|shimmer|snakeskin|tiger\s+stripe|mojo|auto|autograph|patch|relic|memorabilia)\b/i;

const PHONE_PHOTO_RE = /\b(in\s+hand|actual\s+card|you\s+get|see\s+pics?|raw\s+photo)\b/i;

/**
 * Scores how closely an image candidate matches the target card's metadata (`0–100`).
 * Rebalanced so metadata alone sits around ~88–92 and only clean variant/host matches hit 95–100.
 */
export function scoreImageCandidate(
  target: CardImageLookupTarget,
  candidate: Pick<ImageCandidate, "url" | "source" | "title" | "subtitle">
): { confidenceScore: number; confidenceTier: ImageConfidenceTier } {
  const haystack = `${candidate.title} ${candidate.subtitle ?? ""}`.toLowerCase();
  const isGraded = target.condition?.toUpperCase() === "GRADED";
  const targetParallel = (target.parallel ?? "").trim().toLowerCase();
  const targetVariation = (target.variation ?? "").trim().toLowerCase();
  const targetSubset = (target.subset ?? "").trim().toLowerCase();
  const targetSerial = (target.serialNumber ?? "").trim().toLowerCase();
  const targetSetCode = (target.setCode ?? "").trim().toLowerCase();
  const isBaseCard = (!targetParallel || targetParallel === "base") && !targetVariation && !targetSubset;

  let score =
    candidate.source === "catalog"
      ? 52
      : candidate.source === "searxng"
        ? 30
        : 48;

  // 1. Card / player name tokens
  const cleanName = normalizeCardSearchName(target.name);
  const nameTokens = tokenizeAlphaNum(cleanName);
  if (nameTokens.length > 0) {
    const hits = nameTokens.filter((t) => haystack.includes(t)).length;
    if (hits === nameTokens.length) score += 22;
    else if (hits >= Math.ceil(nameTokens.length / 2)) score += 9;
    else score -= 25;
  }

  // 2. Set / brand tokens (+ canonical setCode bonus)
  const setTokens = tokenizeAlphaNum(target.setName).filter((t) => !SET_STOPWORDS.has(t));
  if (setTokens.length > 0) {
    const hits = setTokens.filter((t) => haystack.includes(t)).length;
    const ratio = hits / setTokens.length;
    if (ratio >= 0.6) score += 13;
    else if (hits > 0) score += 6;
  }
  if (targetSetCode && candidate.url.toLowerCase().includes(`/${targetSetCode}`)) {
    score += 5;
  }

  // 3. Card number match / mismatch penalty
  const rawNum = target.cardNumber.trim().replace(/^#/, "");
  if (rawNum) {
    const baseNum = rawNum.split("/")[0]?.trim() ?? rawNum;
    const unpadded = baseNum.replace(/^0+(?=\d)/, "");
    const numVariants = Array.from(new Set([baseNum.toLowerCase(), unpadded.toLowerCase()])).filter(Boolean);
    const hasExactNum = numVariants.some((nv) => {
      const escaped = nv.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:#|\\b)${escaped}(?:/\\d+|\\b)`, "i").test(haystack);
    });
    if (hasExactNum) {
      score += 13;
    } else {
      const otherHashMatch = haystack.match(/#([a-z0-9-]{1,10})\b/i);
      if (otherHashMatch && !numVariants.includes(otherHashMatch[1].toLowerCase())) {
        score -= 18;
      }
    }
  }

  // 4. Year match / mismatch penalty
  if (target.year) {
    const yearStr = String(target.year);
    if (haystack.includes(yearStr)) {
      score += 9;
    } else {
      const otherYear = haystack.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
      if (otherYear && otherYear[1] !== yearStr) {
        score -= 15;
      }
    }
  }

  // 5. Web search noise, condition/slab match, parallel match & clean-scan host preference
  if (candidate.source === "searxng") {
    if (/\b(lot|bundle|booster\s+box|case\s+break|back\s+of\s+card|checklist)\b/i.test(haystack)) {
      score -= 20;
    }

    // Condition / slab match (do not penalize clean flat scans for graded cards)
    const hasSlabCue = SLAB_KEYWORDS_RE.test(haystack) || candidate.url.toLowerCase().includes("psacard.com");
    if (!isGraded && hasSlabCue) {
      score -= 18;
    } else if (isGraded && hasSlabCue) {
      score += 6;
    }

    // Parallel / variation / subset / serial match
    if (isBaseCard) {
      if (PARALLEL_OR_VARIANT_RE.test(haystack)) {
        score -= 16;
      }
    } else {
      if (targetParallel && haystack.includes(targetParallel)) score += 6;
      if (targetVariation && haystack.includes(targetVariation)) score += 8;
      if (targetSubset && haystack.includes(targetSubset)) score += 6;
    }

    if (targetSerial) {
      const serialDigits = targetSerial.replace(/[^0-9/]/g, "");
      if (serialDigits && haystack.includes(serialDigits)) score += 6;
    }

    if (target.isRookie && /\b(rc|rookie)\b/i.test(haystack)) {
      score += 4;
    }

    // Marketplace hand-held photo wording penalty
    if (PHONE_PHOTO_RE.test(haystack)) {
      score -= 8;
    }

    // Clean flat-scan host bonus vs. marketplace/unknown
    const hostRank = scoreImageHost(candidate.url, {
      isGraded,
      gradeCompany: target.gradeCompany,
    });
    if (hostRank === 0) score += 10;
    else if (hostRank === 1) score += 3;
    else if (hostRank === 3) score -= 12;
  }

  const confidenceScore = Math.max(0, Math.min(100, Math.round(score)));
  const confidenceTier: ImageConfidenceTier =
    confidenceScore >= 80 ? "high" : confidenceScore >= 55 ? "medium" : "low";
  return { confidenceScore, confidenceTier };
}

/** Parses a SearXNG resolution string like `"800 x 1120"` or `"800x1120"`. */
function parseResolution(
  raw?: string
): { width: number; height: number; pixels: number; isPortraitCard: boolean } | null {
  if (!raw) return null;
  const match = raw.match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const ratio = width / height;
  // Standard trading card aspect ratio is ~5:7 (0.714)
  return { width, height, pixels: width * height, isPortraitCard: ratio >= 0.6 && ratio <= 0.85 };
}

const TITLE_SPAM_RE =
  /\b(free\s+ship|fast\s+ship|look!?|hot|invest|must\s+see|fire|l@@k|nr|no\s+reserve|rare!+)\b/gi;

/** Scores title cleanliness for deterministic tie-breaking (lower = cleaner). */
function scoreTitleNoise(title: string): number {
  const spamHits = (title.match(TITLE_SPAM_RE) ?? []).length;
  return spamHits * 100 + title.trim().length;
}

/**
 * Resolves external card artwork candidates across Tier 1 (local catalog + public card APIs)
 * and optional Tier 2 (self-hosted SearXNG image search when configured).
 */
export async function resolveCardImageCandidates(
  db: WaxlyDb,
  userId: string,
  card: CardImageLookupTarget,
  options: ResolveCardImagesOptions = {}
): Promise<ResolveCardImagesResult> {
  const fetchFn = options.fetchFn ?? fetch;
  const scryfallSearchFn = options.scryfallSearchFn ?? searchScryfallCards;
  const limit = Math.max(1, Math.min(12, options.limit ?? 4));

  const allowTier2 = options.includeTier2 !== false;
  const searxngUrl = getConfiguredSearxngUrl(db, userId);
  const tier2Configured = Boolean(searxngUrl);

  // Zero-ambiguity fast path when a canonical provider ID is already stored
  const directMatch = await resolveDirectExternalIdCandidate(card, fetchFn);
  if (directMatch) {
    return {
      candidates: [directMatch],
      tier2Configured,
    };
  }

  const tier1 = await resolveTier1Candidates(db, userId, card, { fetchFn, scryfallSearchFn });

  const combined = [...tier1];
  const shouldQueryTier2 =
    allowTier2 && tier2Configured && (options.includeTier2 === true || tier1.length < 3);
  if (shouldQueryTier2) {
    const tier2 = await searchSearxngImages(
      db,
      userId,
      card,
      fetchFn,
      options.pacedTier2,
      options.onTier2RateLimit
    );
    combined.push(...tier2);
  }

  const deduped: ImageCandidate[] = [];
  const seenUrls = new Set<string>();
  for (const candidate of combined) {
    const normalized = candidate.url.trim();
    if (!normalized || seenUrls.has(normalized)) continue;
    seenUrls.add(normalized);
    const scored = scoreImageCandidate(card, { ...candidate, url: normalized });
    deduped.push({
      ...candidate,
      url: normalized,
      ...scored,
    });
  }

  const hostOpts = {
    isGraded: card.condition?.toUpperCase() === "GRADED",
    gradeCompany: card.gradeCompany,
  };
  deduped.sort((a, b) => {
    // 1. Confidence score DESC
    const scoreDiff = (b.confidenceScore ?? 0) - (a.confidenceScore ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    // 2. Host quality tier ASC (flat catalog scans ahead of marketplace photos)
    const hostDiff = scoreImageHost(a.url, hostOpts) - scoreImageHost(b.url, hostOpts);
    if (hostDiff !== 0) return hostDiff;
    // 3. Portrait card aspect ratio & resolution DESC (when provided by SearXNG)
    const resA = parseResolution(a.resolution);
    const resB = parseResolution(b.resolution);
    if (resA || resB) {
      const portraitDiff = (resB?.isPortraitCard ? 1 : 0) - (resA?.isPortraitCard ? 1 : 0);
      if (portraitDiff !== 0) return portraitDiff;
      const pixelDiff = (resB?.pixels ?? 0) - (resA?.pixels ?? 0);
      if (pixelDiff !== 0) return pixelDiff;
    }
    // 4. Cleaner / shorter title ASC
    return scoreTitleNoise(a.title) - scoreTitleNoise(b.title);
  });

  const topScore = deduped[0]?.confidenceScore ?? 0;
  let narrowed = deduped;
  if (topScore >= 90) {
    narrowed = deduped.filter((c) => (c.confidenceScore ?? 0) >= 60);
    return {
      candidates: narrowed.slice(0, Math.min(limit, 3)),
      tier2Configured,
    };
  }
  if (topScore >= 50) {
    narrowed = deduped.filter((c) => (c.confidenceScore ?? 0) >= 35);
  }

  return {
    candidates: narrowed.slice(0, limit),
    tier2Configured,
  };
}
