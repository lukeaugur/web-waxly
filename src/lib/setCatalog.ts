import { randomUUID } from "node:crypto";
import { and, desc, eq, like, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { WaxlyDb } from "@/db";
import {
  cards,
  catalogCards,
  catalogSets,
  type CatalogCardRow,
  type CatalogSetRow,
} from "@/db/schema";
import { fetchWithTimeout } from "./http";
import { parseDollarsToCents } from "./portfolio";
import { SCRYFALL_HEADERS } from "./scryfall";
import {
  fetchTradingCardApiChecklist,
  fetchTradingCardApiSets,
} from "./tradingcardapi";
import { type UniversalSetType } from "./categories";
import { categorySlugSchema, type CardCategory } from "./validation";

export const customSetCardInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  cardNumber: z.string().trim().max(40).optional().default(""),
  year: z.number().int().min(1900).max(2100).nullable().optional(),
  rarity: z.string().trim().max(40).optional().default(""),
  marketValueCents: z.number().int().min(0).optional().default(0),
});

export const customSetInputSchema = z.object({
  category: categorySlugSchema,
  setCode: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1, "Set name is required").max(120),
  releaseYear: z.number().int().min(1900).max(2100).nullable().optional(),
  cards: z.array(customSetCardInputSchema).max(3000).optional().default([]),
});

export const setCatalogActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("sync-directory"),
    category: categorySlugSchema.optional(),
  }),
  z.object({
    action: z.literal("install"),
    setId: z.string().trim().min(1),
    forceRefresh: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("cache"),
    setId: z.string().trim().min(1),
    forceRefresh: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("update-installed"),
  }),
  z.object({
    action: z.literal("refresh-cached"),
  }),
  z.object({
    action: z.literal("install-owned"),
  }),
  z.object({
    action: z.literal("cache-owned"),
  }),
  z.object({
    action: z.literal("create-custom"),
    category: categorySlugSchema,
    setCode: z.string().trim().max(40).optional(),
    name: z.string().trim().min(1).max(120),
    releaseYear: z.number().int().min(1900).max(2100).nullable().optional(),
    cards: z.array(customSetCardInputSchema).max(3000).optional().default([]),
  }),
]);

function slugifySetCode(name: string, releaseYear?: number | null): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  return releaseYear ? `${base}-${releaseYear}` : base || "custom-set";
}

export interface CatalogCardWithSet extends CatalogCardRow {
  setName: string;
  setCode: string;
  setReleaseYear: number | null;
}

function parseReleaseYear(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const yr = Number.parseInt(dateStr.slice(0, 4), 10);
  return Number.isFinite(yr) && yr >= 1900 && yr <= 2100 ? yr : null;
}

export const DIRECTORY_STALE_MS = 7 * 24 * 60 * 60 * 1000;
export const FREE_DIRECTORY_CATEGORIES = ["mtg", "pokemon", "yugioh", "lorcana"] as const;

function mapScryfallSetType(rawType?: string): UniversalSetType {
  switch (rawType) {
    case "core":
      return "flagship";
    case "promo":
      return "promo";
    case "commander":
    case "box":
    case "duel_deck":
    case "from_the_vault":
    case "spellbook":
    case "premium_deck":
    case "starter":
    case "archenemy":
    case "planechase":
      return "box_set";
    case "masterpiece":
    case "token":
    case "memorabilia":
      return "subset";
    default:
      return "expansion";
  }
}

function inferSportsBrand(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("topps")) return "Topps";
  if (lower.includes("bowman")) return "Bowman";
  if (lower.includes("panini") || lower.includes("prizm") || lower.includes("select")) return "Panini";
  if (lower.includes("upper deck") || lower.includes("o-pee-chee")) return "Upper Deck";
  if (lower.includes("donruss") || lower.includes("optic")) return "Donruss";
  if (lower.includes("fleer")) return "Fleer";
  if (lower.includes("leaf")) return "Leaf";
  if (lower.includes("score")) return "Score";
  return "";
}

/** Syncs the lightweight set directory from Scryfall, TCGdx, YGOPRODeck, Lorcast, or TradingCardAPI. */
export async function syncSetDirectory(
  db: WaxlyDb,
  category: CardCategory,
  fetchFn: typeof fetch = fetch,
  options?: { tradingCardApiKey?: string }
): Promise<{ syncedCount: number }> {
  const now = Date.now();
  const rowsToUpsert: Array<{
    id: string;
    category: CardCategory;
    setCode: string;
    name: string;
    brand: string;
    eraOrSeries: string;
    setType: UniversalSetType;
    parentSetCode: string;
    releaseYear: number | null;
    cardCount: number;
  }> = [];

  if (category === "mtg") {
    const res = await fetchWithTimeout("https://api.scryfall.com/sets", {
      headers: SCRYFALL_HEADERS,
      fetchFn,
    });
    if (!res.ok) {
      throw new Error(`Scryfall sets directory failed (${res.status})`);
    }
    const json = (await res.json()) as {
      data?: Array<{
        code?: string;
        name?: string;
        released_at?: string;
        card_count?: number;
        set_type?: string;
        block?: string;
        parent_set_code?: string;
        digital?: boolean;
      }>;
    };
    for (const item of json.data ?? []) {
      if (!item.code || !item.name) continue;
      // Exclude digital-only sets (MTGO, Arena, Alchemy); keep all physical promos & memorabilia
      if (
        item.digital === true ||
        item.set_type === "alchemy" ||
        item.name.toLowerCase().includes("alchemy")
      ) {
        continue;
      }
      rowsToUpsert.push({
        id: `mtg:${item.code.toLowerCase()}`,
        category: "mtg",
        setCode: item.code.toLowerCase(),
        name: item.name,
        brand: "Wizards of the Coast",
        eraOrSeries: item.block?.trim() ?? "",
        setType: mapScryfallSetType(item.set_type),
        parentSetCode: item.parent_set_code?.trim().toLowerCase() ?? "",
        releaseYear: parseReleaseYear(item.released_at),
        cardCount: item.card_count ?? 0,
      });
    }
  } else if (category === "pokemon") {
    const res = await fetchWithTimeout("https://api.tcgdex.net/v2/en/sets", {
      headers: { Accept: "application/json" },
      fetchFn,
    });
    if (!res.ok) {
      throw new Error(`TCGdx sets directory failed (${res.status})`);
    }
    const json = (await res.json()) as Array<{
      id?: string;
      name?: string;
      releaseDate?: string;
      serie?: { name?: string };
      cardCount?: { total?: number; official?: number };
    }>;
    for (const item of Array.isArray(json) ? json : []) {
      if (!item.id || !item.name) continue;
      const code = item.id.toLowerCase();
      const lowerName = item.name.toLowerCase();
      // Exclude TCG Pocket digital-only sets
      if (code.startsWith("tcgp") || lowerName.includes("tcg pocket")) continue;
      const isPromo = code.endsWith("p") || lowerName.includes("promo");
      rowsToUpsert.push({
        id: `pokemon:${code}`,
        category: "pokemon",
        setCode: code,
        name: item.name,
        brand: "The Pokémon Company",
        eraOrSeries: item.serie?.name?.trim() ?? "",
        setType: isPromo ? "promo" : "expansion",
        parentSetCode: "",
        releaseYear: parseReleaseYear(item.releaseDate),
        cardCount: item.cardCount?.total ?? item.cardCount?.official ?? 0,
      });
    }
  } else if (category === "yugioh") {
    const res = await fetchWithTimeout("https://db.ygoprodeck.com/api/v7/cardsets.php", {
      headers: { Accept: "application/json" },
      fetchFn,
    });
    if (!res.ok) {
      throw new Error(`YGOPRODeck sets directory failed (${res.status})`);
    }
    const json = (await res.json()) as Array<{
      set_name?: string;
      set_code?: string;
      num_of_cards?: number;
      tcg_date?: string;
    }>;
    const seen = new Set<string>();
    for (const item of Array.isArray(json) ? json : []) {
      if (!item.set_name || !item.set_code) continue;
      const lowerName = item.set_name.toLowerCase();
      if (lowerName.includes("duel links") || lowerName.includes("master duel")) continue;
      const code = item.set_code.trim().toLowerCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      rowsToUpsert.push({
        id: `yugioh:${code}`,
        category: "yugioh",
        setCode: code,
        name: item.set_name.trim(),
        brand: "Konami",
        eraOrSeries: "",
        setType: lowerName.includes("promo") ? "promo" : "expansion",
        parentSetCode: "",
        releaseYear: parseReleaseYear(item.tcg_date),
        cardCount: item.num_of_cards ?? 0,
      });
    }
  } else if (category === "lorcana") {
    const res = await fetchWithTimeout("https://api.lorcast.com/v0/sets", {
      headers: { Accept: "application/json" },
      fetchFn,
    });
    if (!res.ok) {
      throw new Error(`Lorcast sets directory failed (${res.status})`);
    }
    const json = (await res.json()) as {
      results?: Array<{
        id?: string;
        code?: string;
        name?: string;
        released_at?: string;
      }>;
    };
    for (const item of json.results ?? []) {
      const code = (item.code ?? item.id)?.trim().toLowerCase();
      if (!code || !item.name) continue;
      rowsToUpsert.push({
        id: `lorcana:${code}`,
        category: "lorcana",
        setCode: code,
        name: item.name.trim(),
        brand: "Ravensburger",
        eraOrSeries: "",
        setType: item.name.toLowerCase().includes("promo") ? "promo" : "expansion",
        parentSetCode: "",
        releaseYear: parseReleaseYear(item.released_at),
        cardCount: 0,
      });
    }
  } else if (category === "baseball" || category === "basketball" || category === "football") {
    const apiKey = options?.tradingCardApiKey?.trim();
    if (!apiKey) {
      throw new Error(
        "Trading Card API key is required to sync Sports set directories. Configure it in Settings."
      );
    }
    const sportsSets = await fetchTradingCardApiSets(apiKey, category, fetchFn);
    for (const item of sportsSets) {
      const brand = inferSportsBrand(item.name);
      rowsToUpsert.push({
        id: `${category}:${item.setCode}`,
        category,
        setCode: item.setCode,
        name: item.name,
        brand,
        eraOrSeries: item.releaseYear && brand ? `${item.releaseYear} ${brand}` : "",
        setType: "flagship",
        parentSetCode: "",
        releaseYear: item.releaseYear,
        cardCount: item.cardCount,
      });
    }
  } else {
    throw new Error(`Set directory sync is not yet configured for category "${category}".`);
  }

  db.transaction((tx) => {
    for (const row of rowsToUpsert) {
      tx.insert(catalogSets)
        .values({
          id: row.id,
          category: row.category,
          setCode: row.setCode,
          name: row.name,
          brand: row.brand,
          eraOrSeries: row.eraOrSeries,
          setType: row.setType,
          parentSetCode: row.parentSetCode,
          isDigitalOnly: false,
          releaseYear: row.releaseYear,
          cardCount: row.cardCount,
          installed: false,
          isCustom: false,
          lastSyncedAt: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [catalogSets.category, catalogSets.setCode],
          set: {
            name: row.name,
            brand: row.brand,
            eraOrSeries: row.eraOrSeries,
            setType: row.setType,
            parentSetCode: row.parentSetCode,
            isDigitalOnly: false,
            releaseYear: row.releaseYear,
            cardCount: row.cardCount,
            updatedAt: now,
          },
        })
        .run();
    }
  });

  return { syncedCount: rowsToUpsert.length };
}

/** Auto-syncs a category directory in the background when empty or older than 7 days. */
export async function ensureSetDirectoryFresh(
  db: WaxlyDb,
  category: CardCategory,
  fetchFn: typeof fetch = fetch,
  options?: { tradingCardApiKey?: string; staleMs?: number }
): Promise<{ synced: boolean; syncedCount: number }> {
  const isSports = category === "baseball" || category === "basketball" || category === "football";
  const isFree = (FREE_DIRECTORY_CATEGORIES as readonly string[]).includes(category);
  if (!isFree && !(isSports && options?.tradingCardApiKey?.trim())) {
    return { synced: false, syncedCount: 0 };
  }

  const stats = db
    .select({
      count: sql<number>`count(*)`,
      maxUpdated: sql<number>`coalesce(max(${catalogSets.updatedAt}), 0)`,
    })
    .from(catalogSets)
    .where(and(eq(catalogSets.category, category), eq(catalogSets.isCustom, false)))
    .get();

  const count = Number(stats?.count ?? 0);
  const maxUpdated = Number(stats?.maxUpdated ?? 0);
  const staleMs = options?.staleMs ?? DIRECTORY_STALE_MS;

  if (count > 0 && Date.now() - maxUpdated < staleMs) {
    return { synced: false, syncedCount: 0 };
  }

  try {
    const res = await syncSetDirectory(db, category, fetchFn, options);
    return { synced: true, syncedCount: res.syncedCount };
  } catch {
    return { synced: false, syncedCount: 0 };
  }
}

/** Downloads and caches all card printings for a catalog set into catalog_cards. */
export async function cacheCatalogSet(
  db: WaxlyDb,
  setId: string,
  fetchFn: typeof fetch = fetch,
  options?: { tradingCardApiKey?: string }
): Promise<{ set: CatalogSetRow; cardCount: number }> {
  const targetSet = db.select().from(catalogSets).where(eq(catalogSets.id, setId)).get();
  if (!targetSet) {
    throw new Error("Catalog set not found");
  }

  const mappedCards: Array<typeof catalogCards.$inferInsert> = [];

  if (targetSet.category === "mtg") {
    let nextUrl: string | null =
      `https://api.scryfall.com/cards/search?order=set&q=e%3A${encodeURIComponent(
        targetSet.setCode
      )}&unique=prints`;
    let pages = 0;

    while (nextUrl && pages < 10) {
      pages += 1;
      const res = await fetchWithTimeout(nextUrl, { headers: SCRYFALL_HEADERS, fetchFn });
      if (!res.ok) {
        throw new Error(`Scryfall set cards fetch failed (${res.status})`);
      }
      const json = (await res.json()) as {
        data?: Array<{
          id?: string;
          name?: string;
          collector_number?: string;
          released_at?: string;
          rarity?: string;
          finishes?: string[];
          image_uris?: { small?: string; normal?: string };
          card_faces?: Array<{ image_uris?: { small?: string; normal?: string } }>;
          prices?: { usd?: string | null; usd_foil?: string | null };
        }>;
        has_more?: boolean;
        next_page?: string;
      };

      for (const card of json.data ?? []) {
        if (!card.name) continue;
        const usd = card.prices?.usd ?? card.prices?.usd_foil;
        const imageUrl =
          card.image_uris?.normal ??
          card.image_uris?.small ??
          card.card_faces?.[0]?.image_uris?.normal ??
          card.card_faces?.[0]?.image_uris?.small ??
          null;
        mappedCards.push({
          id: card.id ? `mtg:${card.id}` : randomUUID(),
          setId: targetSet.id,
          category: "mtg",
          name: card.name,
          cardNumber: card.collector_number ?? "",
          year: parseReleaseYear(card.released_at) ?? targetSet.releaseYear,
          rarity: card.rarity ?? "",
          finishOptions: JSON.stringify(card.finishes ?? ["nonfoil"]),
          imageUrl,
          marketValueCents: usd ? parseDollarsToCents(usd) : 0,
          externalId: card.id ?? "",
        });
      }

      nextUrl = json.has_more && json.next_page ? json.next_page : null;
    }
  } else if (targetSet.category === "pokemon") {
    const res = await fetchWithTimeout(
      `https://api.tcgdex.net/v2/en/sets/${encodeURIComponent(targetSet.setCode)}`,
      { headers: { Accept: "application/json" }, fetchFn }
    );
    if (!res.ok) {
      throw new Error(`TCGdx set fetch failed (${res.status})`);
    }
    const json = (await res.json()) as {
      releaseDate?: string;
      cards?: Array<{
        id?: string;
        localId?: string;
        name?: string;
        rarity?: string;
        image?: string;
      }>;
    };
    const setYear = parseReleaseYear(json.releaseDate) ?? targetSet.releaseYear;
    for (const card of json.cards ?? []) {
      if (!card.name) continue;
      mappedCards.push({
        id: card.id ? `pokemon:${card.id}` : randomUUID(),
        setId: targetSet.id,
        category: "pokemon",
        name: card.name,
        cardNumber: card.localId ?? "",
        year: setYear,
        rarity: card.rarity ?? "",
        finishOptions: JSON.stringify(["normal", "holo"]),
        imageUrl: card.image ? `${card.image}/low.webp` : null,
        marketValueCents: 0,
        externalId: card.id ?? "",
      });
    }
  } else if (targetSet.category === "yugioh") {
    const res = await fetchWithTimeout(
      `https://db.ygoprodeck.com/api/v7/cardinfo.php?cardset=${encodeURIComponent(targetSet.name)}`,
      { headers: { Accept: "application/json" }, fetchFn }
    );
    if (!res.ok) {
      throw new Error(`YGOPRODeck set checklist failed (${res.status})`);
    }
    const json = (await res.json()) as {
      data?: Array<{
        id?: number;
        name?: string;
        card_sets?: Array<{
          set_name?: string;
          set_code?: string;
          set_rarity?: string;
          set_price?: string;
        }>;
        card_images?: Array<{ image_url_small?: string; image_url?: string }>;
      }>;
    };
    for (const card of json.data ?? []) {
      if (!card.name) continue;
      const matchingSet =
        card.card_sets?.find(
          (s) =>
            s.set_name?.toLowerCase() === targetSet.name.toLowerCase() ||
            s.set_code?.toLowerCase().startsWith(targetSet.setCode.toLowerCase())
        ) ?? card.card_sets?.[0];
      const setPrice = matchingSet?.set_price;
      let marketValueCents = 0;
      if (setPrice) {
        try {
          marketValueCents = parseDollarsToCents(setPrice);
        } catch {
          marketValueCents = 0;
        }
      }
      mappedCards.push({
        id: card.id ? `yugioh:${targetSet.setCode}:${card.id}:${matchingSet?.set_code ?? ""}` : randomUUID(),
        setId: targetSet.id,
        category: "yugioh",
        name: card.name,
        cardNumber: matchingSet?.set_code ?? "",
        year: targetSet.releaseYear,
        rarity: matchingSet?.set_rarity ?? "",
        finishOptions: "[]",
        imageUrl: card.card_images?.[0]?.image_url_small ?? card.card_images?.[0]?.image_url ?? null,
        marketValueCents,
        externalId: card.id ? String(card.id) : "",
      });
    }
  } else if (targetSet.category === "lorcana") {
    const res = await fetchWithTimeout(
      `https://api.lorcast.com/v0/sets/${encodeURIComponent(targetSet.setCode)}/cards`,
      { headers: { Accept: "application/json" }, fetchFn }
    );
    if (!res.ok) {
      throw new Error(`Lorcast set checklist failed (${res.status})`);
    }
    const json = (await res.json()) as Array<{
      id?: string;
      name?: string;
      version?: string;
      collector_number?: string;
      rarity?: string;
      released_at?: string;
      image_uris?: { digital?: { small?: string; normal?: string } };
      prices?: { usd?: string | null; usd_foil?: string | null };
    }>;
    for (const card of Array.isArray(json) ? json : []) {
      if (!card.name) continue;
      const fullName = card.version ? `${card.name} - ${card.version}` : card.name;
      const usd = card.prices?.usd ?? card.prices?.usd_foil;
      let marketValueCents = 0;
      if (usd) {
        try {
          marketValueCents = parseDollarsToCents(usd);
        } catch {
          marketValueCents = 0;
        }
      }
      mappedCards.push({
        id: card.id ? `lorcana:${card.id}` : randomUUID(),
        setId: targetSet.id,
        category: "lorcana",
        name: fullName,
        cardNumber: card.collector_number ?? "",
        year: parseReleaseYear(card.released_at) ?? targetSet.releaseYear,
        rarity: card.rarity ?? "",
        finishOptions: JSON.stringify(["normal", "foil"]),
        imageUrl: card.image_uris?.digital?.normal ?? card.image_uris?.digital?.small ?? null,
        marketValueCents,
        externalId: card.id ?? "",
      });
    }
  } else if (
    targetSet.category === "baseball" ||
    targetSet.category === "basketball" ||
    targetSet.category === "football"
  ) {
    const apiKey = options?.tradingCardApiKey?.trim();
    if (!apiKey) {
      throw new Error(
        "Trading Card API key is required to cache Sports set checklists. Configure it in Configuration."
      );
    }
    const checklist = await fetchTradingCardApiChecklist(apiKey, targetSet.setCode, fetchFn);
    for (const card of checklist) {
      mappedCards.push({
        id: card.externalId ? `${targetSet.category}:${card.externalId}` : randomUUID(),
        setId: targetSet.id,
        category: targetSet.category,
        name: card.name,
        cardNumber: card.cardNumber,
        year: targetSet.releaseYear,
        rarity: card.rarity,
        finishOptions: "[]",
        imageUrl: card.imageUrl,
        marketValueCents: 0,
        externalId: card.externalId,
      });
    }
  } else {
    throw new Error(`Checklist caching is not yet configured for category "${targetSet.category}".`);
  }

  const now = Date.now();
  db.transaction((tx) => {
    tx.delete(catalogCards).where(eq(catalogCards.setId, targetSet.id)).run();
    for (const card of mappedCards) {
      tx.insert(catalogCards).values(card).run();
    }
    tx.update(catalogSets)
      .set({
        installed: true,
        cardCount: mappedCards.length,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .where(eq(catalogSets.id, targetSet.id))
      .run();
  });

  const updated = db.select().from(catalogSets).where(eq(catalogSets.id, targetSet.id)).get()!;
  return { set: updated, cardCount: mappedCards.length };
}

export const installCatalogSet = cacheCatalogSet;

/** Returns cached cards immediately if available; otherwise fetches & caches the set on demand. */
export async function ensureCatalogSetCached(
  db: WaxlyDb,
  setId: string,
  fetchFn: typeof fetch = fetch,
  options?: { tradingCardApiKey?: string; forceRefresh?: boolean }
): Promise<{ set: CatalogSetRow; cardCount: number; fromCache: boolean }> {
  const targetSet = db.select().from(catalogSets).where(eq(catalogSets.id, setId)).get();
  if (!targetSet) {
    throw new Error("Catalog set not found");
  }
  const existingCount =
    db
      .select({ value: sql<number>`count(*)` })
      .from(catalogCards)
      .where(eq(catalogCards.setId, setId))
      .get()?.value ?? 0;

  if (targetSet.installed && existingCount > 0 && !options?.forceRefresh) {
    return { set: targetSet, cardCount: Number(existingCount), fromCache: true };
  }
  if (targetSet.isCustom) {
    return { set: targetSet, cardCount: Number(existingCount), fromCache: true };
  }

  const res = await cacheCatalogSet(db, setId, fetchFn, options);
  return { ...res, fromCache: false };
}

/** Creates or updates a custom/sports catalog set and its optional card checklist. */
export function upsertCustomCatalogSet(
  db: WaxlyDb,
  input: z.input<typeof customSetInputSchema>
): { set: CatalogSetRow; cardCount: number } {
  const parsed = customSetInputSchema.parse(input);
  const now = Date.now();
  const code = (
    parsed.setCode?.trim() || slugifySetCode(parsed.name, parsed.releaseYear)
  ).toLowerCase();
  const id = `${parsed.category}:${code}`;

  db.transaction((tx) => {
    tx.insert(catalogSets)
      .values({
        id,
        category: parsed.category,
        setCode: code,
        name: parsed.name.trim(),
        releaseYear: parsed.releaseYear ?? null,
        cardCount: parsed.cards.length,
        installed: true,
        isCustom: true,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [catalogSets.category, catalogSets.setCode],
        set: {
          name: parsed.name.trim(),
          releaseYear: parsed.releaseYear ?? null,
          cardCount: parsed.cards.length,
          installed: true,
          lastSyncedAt: now,
          updatedAt: now,
        },
      })
      .run();

    tx.delete(catalogCards).where(eq(catalogCards.setId, id)).run();
    for (const card of parsed.cards) {
      tx.insert(catalogCards)
        .values({
          id: randomUUID(),
          setId: id,
          category: parsed.category,
          name: card.name.trim(),
          cardNumber: card.cardNumber?.trim() ?? "",
          year: card.year ?? parsed.releaseYear ?? null,
          rarity: card.rarity?.trim() ?? "",
          finishOptions: "[]",
          imageUrl: null,
          marketValueCents: card.marketValueCents ?? 0,
          externalId: "",
        })
        .run();
    }
  });

  const saved = db.select().from(catalogSets).where(eq(catalogSets.id, id)).get()!;
  return { set: saved, cardCount: parsed.cards.length };
}

/** Clears a cached set's cards (or deletes a custom set entirely). */
export function clearCachedCatalogSet(db: WaxlyDb, setId: string): void {
  const existing = db.select().from(catalogSets).where(eq(catalogSets.id, setId)).get();
  if (!existing) return;

  db.transaction((tx) => {
    tx.delete(catalogCards).where(eq(catalogCards.setId, setId)).run();
    if (existing.isCustom) {
      tx.delete(catalogSets).where(eq(catalogSets.id, setId)).run();
    } else {
      tx.update(catalogSets)
        .set({ installed: false, lastSyncedAt: null, updatedAt: Date.now() })
        .where(eq(catalogSets.id, setId))
        .run();
    }
  });
}

export const uninstallCatalogSet = clearCachedCatalogSet;

/** Caches any catalog sets matching active owned cards' set names. */
export async function cacheOwnedCatalogSets(
  db: WaxlyDb,
  fetchFn: typeof fetch = fetch,
  options?: { tradingCardApiKey?: string }
): Promise<{ installedCount: number; failedCount: number }> {
  const ownedSets = db
    .select({ category: cards.category, setName: cards.setName })
    .from(cards)
    .where(sql`${cards.status} != 'sold' AND trim(${cards.setName}) != ''`)
    .all();

  const wantedKeys = new Set(
    ownedSets.map((s) => `${s.category}::${s.setName.trim().toLowerCase()}`)
  );

  const candidates = db
    .select()
    .from(catalogSets)
    .where(eq(catalogSets.installed, false))
    .all()
    .filter((cs) => wantedKeys.has(`${cs.category}::${cs.name.trim().toLowerCase()}`));

  let installedCount = 0;
  let failedCount = 0;
  for (const candidate of candidates) {
    try {
      await cacheCatalogSet(db, candidate.id, fetchFn, options);
      installedCount += 1;
    } catch {
      failedCount += 1;
    }
  }
  return { installedCount, failedCount };
}

export const installOwnedCatalogSets = cacheOwnedCatalogSets;

/** Searches local catalog_sets directory with optional category, query, and cached filter. */
export function searchCatalogSets(
  db: WaxlyDb,
  options?: {
    category?: CardCategory;
    query?: string;
    installedOnly?: boolean;
    limit?: number;
  }
): CatalogSetRow[] {
  const conditions = [eq(catalogSets.isDigitalOnly, false)];
  if (options?.category) {
    conditions.push(eq(catalogSets.category, options.category));
  }
  if (options?.installedOnly) {
    conditions.push(eq(catalogSets.installed, true));
  }
  if (options?.query?.trim()) {
    const pattern = `%${options.query.trim()}%`;
    const queryCondition = or(like(catalogSets.name, pattern), like(catalogSets.setCode, pattern));
    if (queryCondition) conditions.push(queryCondition);
  }

  return db
    .select()
    .from(catalogSets)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(catalogSets.installed), desc(catalogSets.releaseYear), catalogSets.name)
    .limit(options?.limit ?? 50)
    .all();
}

/** Searches installed catalog_cards by setId/setName, category, and card name/number query. */
export function searchCatalogCards(
  db: WaxlyDb,
  options: {
    category?: CardCategory;
    setId?: string;
    setName?: string;
    query?: string;
    limit?: number;
  }
): CatalogCardWithSet[] {
  const conditions = [];
  if (options.category) {
    conditions.push(eq(catalogCards.category, options.category));
  }
  if (options.setId) {
    conditions.push(eq(catalogCards.setId, options.setId));
  }
  if (options.setName?.trim()) {
    conditions.push(like(catalogSets.name, `%${options.setName.trim()}%`));
  }
  if (options.query?.trim()) {
    const pattern = `%${options.query.trim()}%`;
    conditions.push(or(like(catalogCards.name, pattern), like(catalogCards.cardNumber, pattern)));
  }

  return db
    .select({
      id: catalogCards.id,
      setId: catalogCards.setId,
      category: catalogCards.category,
      name: catalogCards.name,
      cardNumber: catalogCards.cardNumber,
      subset: catalogCards.subset,
      year: catalogCards.year,
      rarity: catalogCards.rarity,
      finishOptions: catalogCards.finishOptions,
      parallelOptions: catalogCards.parallelOptions,
      imageUrl: catalogCards.imageUrl,
      marketValueCents: catalogCards.marketValueCents,
      externalId: catalogCards.externalId,
      setName: catalogSets.name,
      setCode: catalogSets.setCode,
      setReleaseYear: catalogSets.releaseYear,
    })
    .from(catalogCards)
    .innerJoin(catalogSets, eq(catalogCards.setId, catalogSets.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(catalogCards.cardNumber, catalogCards.name)
    .limit(options.limit ?? 25)
    .all();
}

/**
 * Learn-as-you-go: records a newly added card's set and card printing into
 * catalog_sets / catalog_cards so future entries autofill from your vault's sets.
 */
export function learnCardIntoCatalog(
  db: WaxlyDb,
  input: {
    category: CardCategory;
    setName: string;
    year?: number | null;
    name: string;
    cardNumber?: string;
    marketValueCents?: number;
  }
): { learned: boolean; setId?: string } {
  const trimmedSet = input.setName.trim();
  const trimmedName = input.name.trim();
  if (!trimmedSet || !trimmedName) return { learned: false };

  const normSet = trimmedSet.toLowerCase();
  const normName = trimmedName.toLowerCase();
  const normNum = (input.cardNumber ?? "").trim().toLowerCase();
  const now = Date.now();

  let targetSet = db
    .select()
    .from(catalogSets)
    .where(
      and(
        eq(catalogSets.category, input.category),
        sql`lower(${catalogSets.name}) = ${normSet}`
      )
    )
    .get();

  if (!targetSet) {
    const code = slugifySetCode(trimmedSet, input.year);
    const id = `${input.category}:${code}`;
    db.insert(catalogSets)
      .values({
        id,
        category: input.category,
        setCode: code,
        name: trimmedSet,
        releaseYear: input.year ?? null,
        cardCount: 0,
        installed: true,
        isCustom: true,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .run();
    targetSet = db.select().from(catalogSets).where(eq(catalogSets.id, id)).get();
  }

  if (!targetSet) return { learned: false };

  const existingCard = db
    .select({ id: catalogCards.id })
    .from(catalogCards)
    .where(
      and(
        eq(catalogCards.setId, targetSet.id),
        sql`lower(${catalogCards.name}) = ${normName}`,
        sql`lower(${catalogCards.cardNumber}) = ${normNum}`
      )
    )
    .get();

  if (existingCard) {
    return { learned: false, setId: targetSet.id };
  }

  db.transaction((tx) => {
    tx.insert(catalogCards)
      .values({
        id: randomUUID(),
        setId: targetSet.id,
        category: input.category,
        name: trimmedName,
        cardNumber: (input.cardNumber ?? "").trim(),
        year: input.year ?? targetSet.releaseYear ?? null,
        rarity: "",
        finishOptions: "[]",
        imageUrl: null,
        marketValueCents: Math.max(0, input.marketValueCents ?? 0),
        externalId: "",
      })
      .run();

    if (targetSet.isCustom) {
      tx.update(catalogSets)
        .set({
          cardCount: targetSet.cardCount + 1,
          installed: true,
          updatedAt: now,
        })
        .where(eq(catalogSets.id, targetSet.id))
        .run();
    }
  });

  return { learned: true, setId: targetSet.id };
}
