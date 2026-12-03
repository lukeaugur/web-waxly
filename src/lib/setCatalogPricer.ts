import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogCards, catalogSets, type CatalogSetRow } from "@/db/schema";
import { fetchWithTimeout } from "@/lib/http";
import type { CardCategory } from "@/lib/validation";

export function resolvePricerBaseUrl(customPricingApiUrl: string): string | null {
  const trimmed = customPricingApiUrl.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export function slugifySetCode(name: string, releaseYear?: number | null): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  return releaseYear ? `${base}-${releaseYear}` : base || "custom-set";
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
  const endpoint = `${options.pricerBaseUrl}/v1/catalog/checklist?url=${encodeURIComponent(
    options.url
  )}`;
  const res = await fetchWithTimeout(endpoint, {
    headers: { Accept: "application/json" },
    timeoutMs: 12_000,
    fetchFn: options.fetchFn,
  });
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
