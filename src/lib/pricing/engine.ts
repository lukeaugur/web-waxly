import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogPriceCache } from "@/db/schema";
import { lookupJustTcgPrice } from "@/lib/justtcg";
import { parseCardAttributes, type CardCategory, type CardCondition } from "@/lib/validation";
import {
  estimateCrossGradePrice,
  normalizeCompObservations,
  normalizeDirectFeedPrice,
  type NormalizedValuation,
} from "./normalize";
import {
  fetch130PointSoldCents,
  fetchComcMarketCents,
  fetchCompSniperCents,
  fetchPsaAprCents,
  fetchTheCardApiCents,
  lookupBaseCardAnchorCents,
  lookupLocalSalesCents,
} from "./sportsSources";
import {
  lookupMtgjsonCachedCents,
  lookupScryfallMarketCents,
  lookupTcgCsvMarketCents,
  lookupTcgdexMarketCents,
} from "./tcgSources";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface PricingCardInput {
  id: string;
  userId: string;
  category: CardCategory;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  condition: CardCondition;
  marketValueCents: number;
  attributes: string;
  gradeCompany?: string | null;
  gradeValue?: string | null;
}

export interface ResolveValuationConfig {
  justTcgApiKey?: string;
  theCardApiKey?: string;
  compSniperApiKey?: string;
  platform?: "all" | "ebay" | "tcgplayer";
  force?: boolean;
  fetchFn?: typeof fetch;
}

function buildCacheKey(card: PricingCardInput, finish: string): string {
  const gradePart =
    card.condition === "GRADED"
      ? `${card.gradeCompany ?? ""}:${card.gradeValue ?? ""}`
      : card.condition;
  return [
    card.category,
    card.name.trim().toLowerCase(),
    card.setName.trim().toLowerCase(),
    card.cardNumber.trim().toLowerCase(),
    finish,
    gradePart,
  ].join("::");
}

function writeCatalogCache(
  db: WaxlyDb,
  cacheKey: string,
  val: NormalizedValuation,
  nowMs: number
) {
  db.insert(catalogPriceCache)
    .values({
      cacheKey,
      source: val.sourceDetail,
      marketValueCents: val.marketValueCents,
      sampleCount: val.sampleCount,
      confidence: val.confidence,
      payloadJson: JSON.stringify(val),
      fetchedAt: nowMs,
    })
    .onConflictDoUpdate({
      target: catalogPriceCache.cacheKey,
      set: {
        source: val.sourceDetail,
        marketValueCents: val.marketValueCents,
        sampleCount: val.sampleCount,
        confidence: val.confidence,
        payloadJson: JSON.stringify(val),
        fetchedAt: nowMs,
      },
    })
    .run();
}

/**
 * Multi-source valuation resolver inside Next.js:
 * - Checks SQLite `catalog_price_cache` (24h TTL unless `force: true`)
 * - MTG: JustTCG -> Scryfall + TCGCSV triangulation -> local sales -> base-card anchor
 * - Pokémon: JustTCG -> TCGdex + TCGCSV triangulation -> local sales -> base-card anchor
 * - Sports/Graded: local sales -> CompSniper -> The Card API -> 130point / COMC / PSA APR
 *   -> cross-grade multiplier -> base-card anchor
 */
export async function resolveCardValuation(
  db: WaxlyDb,
  card: PricingCardInput,
  config: ResolveValuationConfig = {}
): Promise<NormalizedValuation | null> {
  const fetchFn = config.fetchFn ?? fetch;
  const attrs = parseCardAttributes(card.attributes);
  const finish = typeof attrs.finish === "string" ? attrs.finish : "nonfoil";
  const parallel = typeof attrs.parallel === "string" ? attrs.parallel : null;
  const gradeCompany =
    card.gradeCompany ?? (typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null);
  const gradeValue =
    card.gradeValue ?? (typeof attrs.gradeValue === "string" ? attrs.gradeValue : null);

  const cacheKey = buildCacheKey(card, finish);
  const nowMs = Date.now();

  if (!config.force) {
    const cached = db
      .select()
      .from(catalogPriceCache)
      .where(eq(catalogPriceCache.cacheKey, cacheKey))
      .get();
    if (cached && nowMs - cached.fetchedAt < CACHE_TTL_MS && cached.marketValueCents > 0) {
      return {
        marketValueCents: cached.marketValueCents,
        sampleCount: cached.sampleCount,
        confidence: cached.confidence,
        source: "api",
        sourceDetail: cached.source,
      };
    }
  }

  let resolved: NormalizedValuation | null = null;

  // 1. TCG (MTG & Pokémon)
  if (card.category === "mtg" || card.category === "pokemon") {
    if (config.justTcgApiKey?.trim()) {
      const justResult = await lookupJustTcgPrice({
        apiKey: config.justTcgApiKey.trim(),
        name: card.name,
        game: card.category,
        setName: card.setName,
        cardNumber: card.cardNumber,
        condition: card.condition,
        finish,
        fetchFn,
      }).catch(() => null);
      if (justResult?.priceCents) {
        resolved = normalizeDirectFeedPrice(justResult.priceCents, "justtcg");
      }
    }

    if (!resolved) {
      const [primaryCents, tcgCsvCents] = await Promise.all([
        card.category === "mtg"
          ? lookupScryfallMarketCents(card.name, finish, fetchFn)
          : lookupTcgdexMarketCents(card.name, { setName: card.setName, finish, fetchFn }),
        lookupTcgCsvMarketCents(
          db,
          { category: card.category, name: card.name, setName: card.setName, finish },
          fetchFn
        ),
      ]);

      const mtgjsonCents =
        card.category === "mtg" ? lookupMtgjsonCachedCents(db, card.name, finish) : null;

      const feedPrices = [primaryCents, tcgCsvCents, mtgjsonCents].filter(
        (c): c is number => typeof c === "number" && c > 0
      );
      if (feedPrices.length > 0) {
        const avg = Math.round(feedPrices.reduce((a, b) => a + b, 0) / feedPrices.length);
        const detail =
          card.category === "mtg"
            ? [
                primaryCents ? "scryfall" : "",
                tcgCsvCents ? "tcgcsv" : "",
                mtgjsonCents ? "mtgjson" : "",
              ]
                .filter(Boolean)
                .join("+") || "scryfall"
            : tcgCsvCents
              ? "tcgdex+tcgcsv"
              : "tcgdex";
        resolved = normalizeDirectFeedPrice(avg, detail, feedPrices.length >= 2 ? 6 : 5);
      }
    }
  }

  // 2. Sports & Graded fallback / primary pipeline
  if (!resolved) {
    const queryParts = [
      card.year ? String(card.year) : "",
      card.setName,
      card.name,
      card.cardNumber ? `#${card.cardNumber}` : "",
      parallel ?? "",
      card.condition === "GRADED" && gradeCompany && gradeValue
        ? `${gradeCompany} ${gradeValue}`
        : "",
    ]
      .filter(Boolean)
      .join(" ");

    const localSales = lookupLocalSalesCents(db, {
      userId: card.userId,
      category: card.category,
      cardName: card.name,
    });
    if (localSales.length >= 2) {
      resolved = normalizeCompObservations(localSales, {
        priorBaselineCents: card.marketValueCents,
        source: "sale",
        sourceDetail: "local-sales",
      });
    }

    if (!resolved) {
      const compPromises: Array<Promise<number[]>> = [];
      if (config.compSniperApiKey?.trim()) {
        compPromises.push(fetchCompSniperCents(config.compSniperApiKey, queryParts, fetchFn));
      }
      if (config.theCardApiKey?.trim()) {
        compPromises.push(
          fetchTheCardApiCents({
            apiKey: config.theCardApiKey,
            name: card.name,
            year: card.year,
            setName: card.setName,
            cardNumber: card.cardNumber,
            parallel,
            gradeCompany,
            gradeValue,
            platform: config.platform ?? "all",
            fetchFn,
          })
        );
      }
      // Free public sources
      compPromises.push(fetch130PointSoldCents(queryParts, fetchFn));
      compPromises.push(fetchComcMarketCents(queryParts, fetchFn));
      if (card.condition === "GRADED") {
        compPromises.push(fetchPsaAprCents(queryParts, fetchFn));
      }

      const batches = await Promise.all(compPromises);
      const combined = [...localSales, ...batches.flat()];
      if (combined.length > 0) {
        resolved = normalizeCompObservations(combined, {
          priorBaselineCents: card.marketValueCents,
          source: "api",
          sourceDetail: "multi-source",
        });
      }
    }
  }

  // 3. Local Inference Fallbacks (Cross-Grade Multiplier / Base-Card Anchor)
  if (!resolved) {
    const anchor = lookupBaseCardAnchorCents(db, {
      userId: card.userId,
      excludeCardId: card.id,
      category: card.category,
      name: card.name,
      preferRaw: card.condition === "GRADED",
    });
    if (anchor) {
      resolved =
        card.condition === "GRADED"
          ? estimateCrossGradePrice(anchor, gradeValue)
          : {
              marketValueCents: anchor,
              sampleCount: 1,
              confidence: "low",
              source: "inferred",
              sourceDetail: "base-card-anchor",
            };
    }
  }

  if (resolved && resolved.source === "api") {
    writeCatalogCache(db, cacheKey, resolved, nowMs);
  }

  return resolved;
}
