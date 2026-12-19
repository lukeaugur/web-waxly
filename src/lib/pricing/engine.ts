import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogPriceCache } from "@/db/schema";
import { buildCardCompQuery } from "@/lib/comps";
import { parseCardAttributes, type CardCategory, type CardCondition } from "@/lib/validation";
import {
  applyConditionMultiplier,
  computeMedian,
  estimateCrossGradePrice,
  normalizeCompObservations,
  normalizeDirectFeedPrice,
  normalizeListedObservations,
  type NormalizedValuation,
} from "./normalize";
import {
  fetch130PointSoldCents,
  fetchComcListedCents,
  fetchPsaAprCents,
  lookupBaseCardAnchorCents,
  lookupLocalSalesCents,
} from "./sportsSources";
import {
  lookupMtgjsonCachedCents,
  lookupScryfallMarketCents,
  lookupTcgCsvBreakdown,
  lookupTcgdexMarketCents,
  lookupYgoProDeckMarketCents,
} from "./tcgSources";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const LOCAL_SALES_FRESH_MS = 90 * 24 * 60 * 60 * 1000;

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
  force?: boolean;
  fetchFn?: typeof fetch;
}

function buildCacheKey(
  card: PricingCardInput,
  finish: string,
  parallel: string,
  variation: string,
  serialNumber: string,
  isRookie: boolean
): string {
  const gradePart =
    card.condition === "GRADED"
      ? `${card.gradeCompany ?? ""}:${card.gradeValue ?? ""}`
      : card.condition;
  return [
    card.category,
    card.name.trim().toLowerCase(),
    card.setName.trim().toLowerCase(),
    card.cardNumber.trim().toLowerCase(),
    card.year ? String(card.year) : "",
    parallel.trim().toLowerCase(),
    variation.trim().toLowerCase(),
    serialNumber.trim().toLowerCase(),
    isRookie ? "rc" : "",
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
 * - MTG: Scryfall + TCGCSV + MTGJSON triangulation -> local sales -> base-card anchor
 * - Pokémon: TCGdex + TCGCSV triangulation -> local sales -> base-card anchor
 * - Sports/Graded: local sales -> 130point / COMC / PSA APR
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
  const parallel = typeof attrs.parallel === "string" ? attrs.parallel : "";
  const variation =
    typeof attrs.variation === "string"
      ? attrs.variation
      : typeof attrs.subset === "string"
        ? attrs.subset
        : "";
  const serialNumber = typeof attrs.serialNumber === "string" ? attrs.serialNumber : "";
  const setCode = typeof attrs.setCode === "string" ? attrs.setCode : undefined;
  const externalId = typeof attrs.externalId === "string" ? attrs.externalId : undefined;
  const language = typeof attrs.language === "string" ? attrs.language : undefined;
  const isRookie = Boolean(attrs.isRookie);
  const gradeCompany =
    card.gradeCompany ?? (typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null);
  const gradeValue =
    card.gradeValue ?? (typeof attrs.gradeValue === "string" ? attrs.gradeValue : null);

  const cacheKey = buildCacheKey(card, finish, parallel, variation, serialNumber, isRookie);
  const nowMs = Date.now();

  if (!config.force) {
    const cached = db
      .select()
      .from(catalogPriceCache)
      .where(eq(catalogPriceCache.cacheKey, cacheKey))
      .get();
    if (cached && nowMs - cached.fetchedAt < CACHE_TTL_MS) {
      let cachedListedCents: number | undefined;
      try {
        const parsed = JSON.parse(cached.payloadJson) as { listedPriceCents?: unknown };
        if (typeof parsed.listedPriceCents === "number" && parsed.listedPriceCents > 0) {
          cachedListedCents = parsed.listedPriceCents;
        }
      } catch {
        // Ignore malformed cache payloadJson
      }
      if (cached.marketValueCents > 0 || (cachedListedCents ?? 0) > 0) {
        return {
          marketValueCents: cached.marketValueCents,
          ...(cachedListedCents ? { listedPriceCents: cachedListedCents } : {}),
          sampleCount: cached.sampleCount,
          confidence: cached.confidence,
          source: "api",
          sourceDetail: cached.source,
        };
      }
    }
  }

  let resolved: NormalizedValuation | null = null;

  // 1. TCG (MTG & Pokémon)
  if (card.category === "mtg" || card.category === "pokemon") {
    const [primaryCents, tcgCsvBreakdown] = await Promise.all([
      card.category === "mtg"
        ? lookupScryfallMarketCents(card.name, finish, {
            setName: card.setName,
            setCode,
            cardNumber: card.cardNumber,
            externalId,
            fetchFn,
          })
        : lookupTcgdexMarketCents(card.name, {
            setName: card.setName,
            setCode,
            cardNumber: card.cardNumber,
            externalId,
            language,
            finish,
            fetchFn,
          }),
      lookupTcgCsvBreakdown(
        db,
        {
          category: card.category,
          name: card.name,
          setName: card.setName,
          cardNumber: card.cardNumber,
          finish,
        },
        fetchFn
      ),
    ]);

    const tcgCsvCents = tcgCsvBreakdown?.marketCents ?? null;
    const tcgCsvListedCents = tcgCsvBreakdown?.listedCents ?? null;

    const mtgjsonCents =
      card.category === "mtg" ? lookupMtgjsonCachedCents(db, card.name, finish) : null;

    const feedPrices = [primaryCents, tcgCsvCents, mtgjsonCents]
      .filter((c): c is number => typeof c === "number" && c > 0)
      .sort((a, b) => a - b);
    if (feedPrices.length > 0) {
      const medianCents = computeMedian(feedPrices);
      const conditionAdjustedCents =
        card.condition === "GRADED"
          ? medianCents
          : applyConditionMultiplier(medianCents, card.condition);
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
      resolved = normalizeDirectFeedPrice(
        conditionAdjustedCents,
        detail,
        feedPrices.length >= 2 ? 6 : 5
      );
      if (resolved && tcgCsvListedCents && tcgCsvListedCents > 0) {
        resolved.listedPriceCents = tcgCsvListedCents;
      }
    } else if (tcgCsvListedCents && tcgCsvListedCents > 0) {
      resolved = {
        marketValueCents: 0,
        listedPriceCents: tcgCsvListedCents,
        sampleCount: 1,
        confidence: "low",
        source: "api",
        sourceDetail: "tcgcsv-listed",
      };
    }
  }

  // 1b. Yu-Gi-Oh! (YGOPRODeck direct API)
  if (!resolved && card.category === "yugioh") {
    const ygoCents = await lookupYgoProDeckMarketCents(card.name, {
      setName: card.setName,
      setCode,
      cardNumber: card.cardNumber,
      externalId,
      fetchFn,
    });
    if (ygoCents && ygoCents > 0) {
      const conditionAdjustedCents =
        card.condition === "GRADED"
          ? ygoCents
          : applyConditionMultiplier(ygoCents, card.condition);
      resolved = normalizeDirectFeedPrice(conditionAdjustedCents, "ygoprodeck", 5);
    }
  }

  // 2. Sports & Graded fallback / primary pipeline
  if (!resolved) {
    const queryParts = buildCardCompQuery({
      category: card.category,
      name: card.name,
      setName: card.setName,
      cardNumber: card.cardNumber,
      year: card.year,
      attributes: {
        ...attrs,
        ...(gradeCompany ? { gradeCompany } : {}),
        ...(gradeValue ? { gradeValue } : {}),
      },
    });

    const freshLocalSales = lookupLocalSalesCents(db, {
      userId: card.userId,
      category: card.category,
      cardName: card.name,
      setName: card.setName,
      maxAgeMs: LOCAL_SALES_FRESH_MS,
      nowMs,
    });
    if (freshLocalSales.length >= 2) {
      resolved = normalizeCompObservations(freshLocalSales, {
        priorBaselineCents: card.marketValueCents,
        source: "sale",
        sourceDetail: "local-sales",
      });
    }

    if (!resolved) {
      const anyLocalSales =
        freshLocalSales.length > 0
          ? freshLocalSales
          : lookupLocalSalesCents(db, {
              userId: card.userId,
              category: card.category,
              cardName: card.name,
            });
      // Free public sold comps vs. active asking listings (COMC)
      const soldPromises: Array<Promise<number[]>> = [fetch130PointSoldCents(queryParts, fetchFn)];
      if (card.condition === "GRADED") {
        soldPromises.push(fetchPsaAprCents(queryParts, fetchFn));
      }

      const [soldBatches, listedRaw] = await Promise.all([
        Promise.all(soldPromises),
        fetchComcListedCents(queryParts, fetchFn),
      ]);
      const listedPriceCents = normalizeListedObservations(listedRaw);
      const soldCombined = [...freshLocalSales, ...soldBatches.flat()];
      if (soldCombined.length > 0) {
        resolved = normalizeCompObservations(soldCombined, {
          priorBaselineCents: card.marketValueCents,
          source: "api",
          sourceDetail: "multi-source",
        });
        if (resolved && listedPriceCents > 0) {
          resolved.listedPriceCents = listedPriceCents;
        }
      } else if (anyLocalSales.length > 0) {
        resolved = normalizeCompObservations(anyLocalSales, {
          priorBaselineCents: card.marketValueCents,
          source: "sale",
          sourceDetail: "local-sales-historical",
        });
      } else if (listedPriceCents > 0) {
        resolved = {
          marketValueCents: 0,
          listedPriceCents,
          sampleCount: listedRaw.length,
          confidence: "low",
          source: "api",
          sourceDetail: "comc-listed",
        };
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
