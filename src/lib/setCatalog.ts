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
import { parseDollarsToCents } from "./portfolio";
import { SCRYFALL_HEADERS } from "./scryfall";
import {
  fetchTradingCardApiChecklist,
  fetchTradingCardApiSets,
} from "./tradingcardapi";
import { CATEGORIES, type CardCategory } from "./validation";

export const customSetCardInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  cardNumber: z.string().trim().max(40).optional().default(""),
  year: z.number().int().min(1900).max(2100).nullable().optional(),
  rarity: z.string().trim().max(40).optional().default(""),
  marketValueCents: z.number().int().min(0).optional().default(0),
});

export const customSetInputSchema = z.object({
  category: z.enum(CATEGORIES),
  setCode: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1, "Set name is required").max(120),
  releaseYear: z.number().int().min(1900).max(2100).nullable().optional(),
  cards: z.array(customSetCardInputSchema).max(3000).optional().default([]),
});

export const setCatalogActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("sync-directory"),
    category: z.enum(CATEGORIES).optional(),
  }),
  z.object({
    action: z.literal("install"),
    setId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("update-installed"),
  }),
  z.object({
    action: z.literal("install-owned"),
  }),
  z.object({
    action: z.literal("create-custom"),
    category: z.enum(CATEGORIES),
    setCode: z.string().trim().max(40).optional(),
    name: z.string().trim().min(1).max(120),
    releaseYear: z.number().int().min(1900).max(2100).nullable().optional(),
    cards: z.array(customSetCardInputSchema).max(3000).optional().default([]),
  }),
  z.object({
    action: z.literal("import-url"),
    category: z.enum(CATEGORIES),
    url: z
      .string()
      .trim()
      .url()
      .refine((u) => /^https?:\/\//i.test(u), "Enter a valid http(s) URL"),
    name: z.string().trim().max(120).optional(),
    releaseYear: z.number().int().min(1900).max(2100).nullable().optional(),
  }),
]);

export function resolvePricerBaseUrl(customPricingApiUrl: string): string | null {
  const trimmed = customPricingApiUrl.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export interface CatalogCardWithSet extends CatalogCardRow {
  setName: string;
  setCode: string;
  setReleaseYear: number | null;
}

function slugifySetCode(name: string, releaseYear?: number | null): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  return releaseYear ? `${base}-${releaseYear}` : base || "custom-set";
}

function parseReleaseYear(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const yr = Number.parseInt(dateStr.slice(0, 4), 10);
  return Number.isFinite(yr) && yr >= 1900 && yr <= 2100 ? yr : null;
}

/** Syncs the lightweight set directory from Scryfall (MTG), TCGdx (Pokemon), or TradingCardAPI (Sports). */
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
    releaseYear: number | null;
    cardCount: number;
  }> = [];

  if (category === "mtg") {
    const res = await fetchFn("https://api.scryfall.com/sets", {
      headers: SCRYFALL_HEADERS,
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
      }>;
    };
    for (const item of json.data ?? []) {
      if (!item.code || !item.name) continue;
      if (item.set_type === "token" || item.set_type === "memorabilia") continue;
      rowsToUpsert.push({
        id: `mtg:${item.code.toLowerCase()}`,
        category: "mtg",
        setCode: item.code.toLowerCase(),
        name: item.name,
        releaseYear: parseReleaseYear(item.released_at),
        cardCount: item.card_count ?? 0,
      });
    }
  } else if (category === "pokemon") {
    const res = await fetchFn("https://api.tcgdex.net/v2/en/sets", {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`TCGdx sets directory failed (${res.status})`);
    }
    const json = (await res.json()) as Array<{
      id?: string;
      name?: string;
      releaseDate?: string;
      cardCount?: { total?: number; official?: number };
    }>;
    for (const item of Array.isArray(json) ? json : []) {
      if (!item.id || !item.name) continue;
      rowsToUpsert.push({
        id: `pokemon:${item.id.toLowerCase()}`,
        category: "pokemon",
        setCode: item.id.toLowerCase(),
        name: item.name,
        releaseYear: parseReleaseYear(item.releaseDate),
        cardCount: item.cardCount?.total ?? item.cardCount?.official ?? 0,
      });
    }
  } else {
    const apiKey = options?.tradingCardApiKey?.trim();
    if (!apiKey) {
      throw new Error(
        "Trading Card API key is required to sync Sports set directories. Configure it in Settings."
      );
    }
    const sportsSets = await fetchTradingCardApiSets(apiKey, category, fetchFn);
    for (const item of sportsSets) {
      rowsToUpsert.push({
        id: `${category}:${item.setCode}`,
        category,
        setCode: item.setCode,
        name: item.name,
        releaseYear: item.releaseYear,
        cardCount: item.cardCount,
      });
    }
  }

  db.transaction((tx) => {
    for (const row of rowsToUpsert) {
      tx.insert(catalogSets)
        .values({
          id: row.id,
          category: row.category,
          setCode: row.setCode,
          name: row.name,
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

/** Scrapes a set checklist URL via waxly-pricer and persists it in Waxly's catalog_sets & catalog_cards. */
export async function importCatalogSetFromPricerUrl(
  db: WaxlyDb,
  options: {
    category: CardCategory;
    url: string;
    name?: string;
    releaseYear?: number | null;
    setId?: string;
    pricerBaseUrl: string;
    fetchFn?: typeof fetch;
  }
): Promise<{ set: CatalogSetRow; cardCount: number }> {
  const doFetch = options.fetchFn ?? fetch;
  const endpoint = `${options.pricerBaseUrl}/v1/catalog/checklist?url=${encodeURIComponent(
    options.url
  )}`;
  const res = await doFetch(endpoint, { headers: { Accept: "application/json" } });
  const data = (await res.json()) as {
    setName?: string;
    cards?: Array<{
      number?: string;
      name?: string;
      rarity?: string;
      estimatedCents?: number;
    }>;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Pricer checklist scrape failed (${res.status})`);
  }

  const finalName = options.name?.trim() || data.setName?.trim() || "Imported Set";
  const yearMatch = finalName.match(/\b(19\d{2}|20\d{2})\b/);
  const finalYear =
    options.releaseYear ?? (yearMatch ? Number.parseInt(yearMatch[1], 10) : null);
  const code = slugifySetCode(finalName, finalYear);
  const id = options.setId ?? `${options.category}:${code}`;
  const now = Date.now();

  const mappedCards: Array<typeof catalogCards.$inferInsert> = (data.cards ?? [])
    .filter((c): c is { name: string; number?: string; rarity?: string; estimatedCents?: number } =>
      Boolean(c.name?.trim())
    )
    .map((c) => ({
      id: randomUUID(),
      setId: id,
      category: options.category,
      name: c.name.trim(),
      cardNumber: c.number?.trim() ?? "",
      year: finalYear,
      rarity: c.rarity?.trim() ?? "",
      finishOptions: "[]",
      imageUrl: null,
      marketValueCents: Math.max(0, c.estimatedCents ?? 0),
      externalId: "",
    }));

  db.transaction((tx) => {
    tx.insert(catalogSets)
      .values({
        id,
        category: options.category,
        setCode: code,
        name: finalName,
        releaseYear: finalYear,
        cardCount: mappedCards.length,
        installed: true,
        isCustom: false,
        sourceUrl: options.url,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [catalogSets.category, catalogSets.setCode],
        set: {
          name: finalName,
          releaseYear: finalYear,
          cardCount: mappedCards.length,
          installed: true,
          sourceUrl: options.url,
          lastSyncedAt: now,
          updatedAt: now,
        },
      })
      .run();

    tx.delete(catalogCards).where(eq(catalogCards.setId, id)).run();
    for (const card of mappedCards) {
      tx.insert(catalogCards).values(card).run();
    }
  });

  const saved = db.select().from(catalogSets).where(eq(catalogSets.id, id)).get()!;
  return { set: saved, cardCount: mappedCards.length };
}

/** Downloads and installs all card printings for a Scryfall, TCGdx, TradingCardAPI, or sourceUrl set into catalog_cards. */
export async function installCatalogSet(
  db: WaxlyDb,
  setId: string,
  fetchFn: typeof fetch = fetch,
  options?: { tradingCardApiKey?: string; pricerBaseUrl?: string }
): Promise<{ set: CatalogSetRow; cardCount: number }> {
  const targetSet = db.select().from(catalogSets).where(eq(catalogSets.id, setId)).get();
  if (!targetSet) {
    throw new Error("Catalog set not found");
  }

  if (targetSet.sourceUrl) {
    if (!options?.pricerBaseUrl) {
      throw new Error(
        "Custom Pricing Sidecar URL is required to re-sync URL-imported sets. Configure it in Settings."
      );
    }
    return importCatalogSetFromPricerUrl(db, {
      category: targetSet.category,
      url: targetSet.sourceUrl,
      name: targetSet.name,
      releaseYear: targetSet.releaseYear,
      setId: targetSet.id,
      pricerBaseUrl: options.pricerBaseUrl,
      fetchFn,
    });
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
      const res = await fetchFn(nextUrl, { headers: SCRYFALL_HEADERS });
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
    const res = await fetchFn(
      `https://api.tcgdex.net/v2/en/sets/${encodeURIComponent(targetSet.setCode)}`,
      { headers: { Accept: "application/json" } }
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
  } else {
    const apiKey = options?.tradingCardApiKey?.trim();
    if (!apiKey) {
      throw new Error(
        "Trading Card API key is required to install Sports set checklists. Configure it in Settings."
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

/** Uninstalls a set's cards (or deletes a custom set entirely). */
export function uninstallCatalogSet(db: WaxlyDb, setId: string): void {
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

/** Installs any catalog sets matching active owned cards' set names. */
export async function installOwnedCatalogSets(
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
      await installCatalogSet(db, candidate.id, fetchFn, options);
      installedCount += 1;
    } catch {
      failedCount += 1;
    }
  }
  return { installedCount, failedCount };
}

/** Searches local catalog_sets directory with optional category, query, and installed filter. */
export function searchCatalogSets(
  db: WaxlyDb,
  options?: {
    category?: CardCategory;
    query?: string;
    installedOnly?: boolean;
    limit?: number;
  }
): CatalogSetRow[] {
  const conditions = [];
  if (options?.category) {
    conditions.push(eq(catalogSets.category, options.category));
  }
  if (options?.installedOnly) {
    conditions.push(eq(catalogSets.installed, true));
  }
  if (options?.query?.trim()) {
    const pattern = `%${options.query.trim()}%`;
    conditions.push(or(like(catalogSets.name, pattern), like(catalogSets.setCode, pattern)));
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
      year: catalogCards.year,
      rarity: catalogCards.rarity,
      finishOptions: catalogCards.finishOptions,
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
