import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogPriceCache } from "@/db/schema";
import { buildCardCompQuery } from "@/lib/comps";
import { safeJsonParse } from "@/lib/format";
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
  isRookie: boolean,
  language: string = "",
  setCode: string = "",
  externalId: string = ""
): string {
  const gradePart =
    card.condition === "GRADED"
      ? `${card.gradeCompany ?? ""}:${card.gradeValue ?? ""}`
      : card.condition;
  return [
    card.category,
    card.name.trim().toLowerCase(),
    card.setName.trim().toLowerCase(),
    setCode.trim().toLowerCase(),
    card.cardNumber.trim().toLowerCase(),
    card.year ? String(card.year) : "",
    externalId.trim().toLowerCase(),
    language.trim().toLowerCase(),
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
interface PricingLookupContext {
  attrs: Record<string, unknown>;
  finish: string;
  parallel: string;
  variation: string;
  serialNumber: string;
  setCode: string | undefined;
  externalId: string | undefined;
  language: string | undefined;
  isRookie: boolean;
  gradeCompany: string | null;
  gradeValue: string | null;
}

function readCachedValuation(
  db: WaxlyDb,
  cacheKey: string,
  nowMs: number
): NormalizedValuation | null {
  const cached = db
    .select()
    .from(catalogPriceCache)
    .where(eq(catalogPriceCache.cacheKey, cacheKey))
    .get();
  if (!cached || nowMs - cached.fetchedAt >= CACHE_TTL_MS) {
    return null;
  }
  const parsed = safeJsonParse<{ listedPriceCents?: unknown }>(cached.payloadJson, {});
  const cachedListedCents =
    typeof parsed.listedPriceCents === "number" && parsed.listedPriceCents > 0
      ? parsed.listedPriceCents
      : undefined;
  if (cached.marketValueCents <= 0 && !cachedListedCents) {
    return null;
  }
  return {
    marketValueCents: cached.marketValueCents,
    ...(cachedListedCents ? { listedPriceCents: cachedListedCents } : {}),
    sampleCount: cached.sampleCount,
    confidence: cached.confidence,
    source: "api",
    sourceDetail: cached.source,
  };
}

async function resolveTcgValuation(
  db: WaxlyDb,
  card: PricingCardInput & { category: "mtg" | "pokemon" },
  ctx: PricingLookupContext,
  fetchFn: typeof fetch
): Promise<NormalizedValuation | null> {
  const [primaryCents, tcgCsvBreakdown] = await Promise.all([
    card.category === "mtg"
      ? lookupScryfallMarketCents(card.name, ctx.finish, {
          setName: card.setName,
          setCode: ctx.setCode,
          cardNumber: card.cardNumber,
          externalId: ctx.externalId,
          fetchFn,
        })
      : lookupTcgdexMarketCents(card.name, {
          setName: card.setName,
          setCode: ctx.setCode,
          cardNumber: card.cardNumber,
          externalId: ctx.externalId,
          language: ctx.language,
          finish: ctx.finish,
          fetchFn,
        }),
    lookupTcgCsvBreakdown(
      db,
      {
        category: card.category,
        name: card.name,
        setName: card.setName,
        cardNumber: card.cardNumber,
        finish: ctx.finish,
      },
      fetchFn
    ),
  ]);

  const tcgCsvCents = tcgCsvBreakdown?.marketCents ?? null;
  const tcgCsvListedCents = tcgCsvBreakdown?.listedCents ?? null;
  const mtgjsonCents =
    card.category === "mtg" ? lookupMtgjsonCachedCents(db, card.name, ctx.finish) : null;

  const feedPrices = [primaryCents, tcgCsvCents, mtgjsonCents]
    .filter((c): c is number => typeof c === "number" && c > 0)
    .sort((a, b) => a - b);

  if (feedPrices.length > 0) {
    const medianCents = computeMedian(feedPrices);
    const conditionAdjustedCents = applyConditionMultiplier(medianCents, card.condition);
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
    const resolved = normalizeDirectFeedPrice(
      conditionAdjustedCents,
      detail,
      feedPrices.length >= 2 ? 6 : 5
    );
    if (resolved && tcgCsvListedCents && tcgCsvListedCents > 0) {
      resolved.listedPriceCents = tcgCsvListedCents;
    }
    return resolved;
  }

  if (tcgCsvListedCents && tcgCsvListedCents > 0) {
    return {
      marketValueCents: 0,
      listedPriceCents: tcgCsvListedCents,
      sampleCount: 1,
      confidence: "low",
      source: "api",
      sourceDetail: "tcgcsv-listed",
    };
  }
  return null;
}

async function resolveSportsValuation(
  db: WaxlyDb,
  card: PricingCardInput,
  ctx: PricingLookupContext,
  nowMs: number,
  fetchFn: typeof fetch
): Promise<NormalizedValuation | null> {
  const queryParts = buildCardCompQuery({
    category: card.category,
    name: card.name,
    setName: card.setName,
    cardNumber: card.cardNumber,
    year: card.year,
    attributes: {
      ...ctx.attrs,
      ...(ctx.gradeCompany ? { gradeCompany: ctx.gradeCompany } : {}),
      ...(ctx.gradeValue ? { gradeValue: ctx.gradeValue } : {}),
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
    return normalizeCompObservations(freshLocalSales, {
      priorBaselineCents: card.marketValueCents,
      source: "sale",
      sourceDetail: "local-sales",
    });
  }

  const anyLocalSales =
    freshLocalSales.length > 0
      ? freshLocalSales
      : lookupLocalSalesCents(db, {
          userId: card.userId,
          category: card.category,
          cardName: card.name,
        });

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
    const resolved = normalizeCompObservations(soldCombined, {
      priorBaselineCents: card.marketValueCents,
      source: "api",
      sourceDetail: "multi-source",
    });
    if (resolved && listedPriceCents > 0) {
      resolved.listedPriceCents = listedPriceCents;
    }
    return resolved;
  }
  if (anyLocalSales.length > 0) {
    return normalizeCompObservations(anyLocalSales, {
      priorBaselineCents: card.marketValueCents,
      source: "sale",
      sourceDetail: "local-sales-historical",
    });
  }
  if (listedPriceCents > 0) {
    return {
      marketValueCents: 0,
      listedPriceCents,
      sampleCount: listedRaw.length,
      confidence: "low",
      source: "api",
      sourceDetail: "comc-listed",
    };
  }
  return null;
}

export async function resolveCardValuation(
  db: WaxlyDb,
  card: PricingCardInput,
  config: ResolveValuationConfig = {}
): Promise<NormalizedValuation | null> {
  const fetchFn = config.fetchFn ?? fetch;
  const attrs = parseCardAttributes(card.attributes);
  const ctx: PricingLookupContext = {
    attrs,
    finish: typeof attrs.finish === "string" ? attrs.finish : "nonfoil",
    parallel: typeof attrs.parallel === "string" ? attrs.parallel : "",
    variation:
      typeof attrs.variation === "string"
        ? attrs.variation
        : typeof attrs.subset === "string"
          ? attrs.subset
          : "",
    serialNumber: typeof attrs.serialNumber === "string" ? attrs.serialNumber : "",
    setCode: typeof attrs.setCode === "string" ? attrs.setCode : undefined,
    externalId: typeof attrs.externalId === "string" ? attrs.externalId : undefined,
    language: typeof attrs.language === "string" ? attrs.language : undefined,
    isRookie: Boolean(attrs.isRookie),
    gradeCompany:
      card.gradeCompany ?? (typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null),
    gradeValue:
      card.gradeValue ?? (typeof attrs.gradeValue === "string" ? attrs.gradeValue : null),
  };

  const cacheKey = buildCacheKey(
    card,
    ctx.finish,
    ctx.parallel,
    ctx.variation,
    ctx.serialNumber,
    ctx.isRookie,
    ctx.language,
    ctx.setCode,
    ctx.externalId
  );
  const nowMs = Date.now();

  if (!config.force) {
    const cached = readCachedValuation(db, cacheKey, nowMs);
    if (cached) return cached;
  }

  let resolved: NormalizedValuation | null = null;

  // Graded TCG slabs should resolve via sold comps / cross-grade estimation rather than raw NM feed prices.
  if (card.condition !== "GRADED") {
    if (card.category === "mtg" || card.category === "pokemon") {
      resolved = await resolveTcgValuation(
        db,
        { ...card, category: card.category },
        ctx,
        fetchFn
      );
    } else if (card.category === "yugioh") {
      const ygoCents = await lookupYgoProDeckMarketCents(card.name, {
        setName: card.setName,
        setCode: ctx.setCode,
        cardNumber: card.cardNumber,
        externalId: ctx.externalId,
        fetchFn,
      });
      if (ygoCents && ygoCents > 0) {
        const conditionAdjustedCents = applyConditionMultiplier(ygoCents, card.condition);
        resolved = normalizeDirectFeedPrice(conditionAdjustedCents, "ygoprodeck", 5);
      }
    }
  }

  if (!resolved) {
    resolved = await resolveSportsValuation(db, card, ctx, nowMs, fetchFn);
  }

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
          ? estimateCrossGradePrice(anchor, ctx.gradeValue)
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
