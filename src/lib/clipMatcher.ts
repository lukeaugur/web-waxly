import { and, eq, isNotNull } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { appSettings, catalogCards, catalogSets } from "@/db/schema";
import type { CardCategory } from "./validation";

export const CLIP_MODEL_ID = "Xenova/clip-vit-base-patch32";
const CLIP_CACHE_SETTING_KEY = "clip_embeddings_v1";

export interface ClipCandidate {
  id: string;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  category: CardCategory;
  imageUrl: string | null;
  marketValueCents: number;
  embedding: number[];
}

export interface ClipMatchResult {
  id: string;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  category: CardCategory;
  imageUrl: string | null;
  marketValueCents: number;
  similarity: number;
}

/** Computes cosine similarity in [-1, 1] between two equal-length vectors. */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/** Ranks catalog candidates by cosine similarity to the query embedding. */
export function rankVisualMatches(
  queryVector: readonly number[],
  candidates: readonly ClipCandidate[],
  topK = 5
): ClipMatchResult[] {
  return candidates
    .map((c) => ({
      id: c.id,
      name: c.name,
      setName: c.setName,
      cardNumber: c.cardNumber,
      year: c.year,
      category: c.category,
      imageUrl: c.imageUrl,
      marketValueCents: c.marketValueCents,
      similarity: cosineSimilarity(queryVector, c.embedding),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, Math.max(1, topK));
}

type FeatureExtractionFn = (
  input: unknown,
  options?: Record<string, unknown>
) => Promise<{ data: ArrayLike<number> }>;

let cachedExtractorPromise: Promise<FeatureExtractionFn> | null = null;

async function getClipExtractor(): Promise<FeatureExtractionFn> {
  if (!cachedExtractorPromise) {
    cachedExtractorPromise = (async () => {
      const transformers = await import("@huggingface/transformers");
      const pipe = await transformers.pipeline("image-feature-extraction", CLIP_MODEL_ID, {
        dtype: "q8",
      });
      return pipe as unknown as FeatureExtractionFn;
    })();
  }
  return cachedExtractorPromise;
}

/** Embeds a base64 data URL or remote image URL into a normalized CLIP feature vector. */
export async function computeImageEmbedding(imageInput: string): Promise<number[]> {
  const extractor = await getClipExtractor();
  const output = await extractor(imageInput, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

function loadEmbeddingCache(db: WaxlyDb): Record<string, number[]> {
  const row = db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, CLIP_CACHE_SETTING_KEY))
    .get();
  if (!row?.value) return {};
  try {
    const parsed = JSON.parse(row.value) as Record<string, number[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveEmbeddingCache(db: WaxlyDb, cache: Record<string, number[]>) {
  const now = Date.now();
  const serialized = JSON.stringify(cache);
  db.insert(appSettings)
    .values({ key: CLIP_CACHE_SETTING_KEY, value: serialized, updatedAt: now })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: serialized, updatedAt: now },
    })
    .run();
}

/**
 * Matches a scanned card image against installed `catalog_cards` thumbnails using
 * local CPU ONNX CLIP embeddings (`Xenova/clip-vit-base-patch32`).
 */
export async function matchImageAgainstCatalog(
  db: WaxlyDb,
  imageBase64: string,
  options: {
    category?: CardCategory;
    topK?: number;
    maxNewEmbeddingsPerCall?: number;
    embedder?: (input: string) => Promise<number[]>;
  } = {}
): Promise<{
  matches: ClipMatchResult[];
  indexedCount: number;
  totalWithImages: number;
}> {
  const embedder = options.embedder ?? computeImageEmbedding;
  const maxNew = options.maxNewEmbeddingsPerCall ?? 25;

  const conditions = [eq(catalogSets.installed, true), isNotNull(catalogCards.imageUrl)];
  if (options.category) {
    conditions.push(eq(catalogCards.category, options.category));
  }

  const rows = db
    .select({
      id: catalogCards.id,
      name: catalogCards.name,
      setName: catalogSets.name,
      cardNumber: catalogCards.cardNumber,
      year: catalogCards.year,
      category: catalogCards.category,
      imageUrl: catalogCards.imageUrl,
      marketValueCents: catalogCards.marketValueCents,
    })
    .from(catalogCards)
    .innerJoin(catalogSets, eq(catalogCards.setId, catalogSets.id))
    .where(and(...conditions))
    .all();

  if (rows.length === 0) {
    return { matches: [], indexedCount: 0, totalWithImages: 0 };
  }

  const queryDataUrl = imageBase64.startsWith("data:")
    ? imageBase64
    : `data:image/jpeg;base64,${imageBase64}`;
  const queryVector = await embedder(queryDataUrl);

  const cache = loadEmbeddingCache(db);
  let newlyComputed = 0;
  const candidates: ClipCandidate[] = [];

  for (const row of rows) {
    if (!row.imageUrl) continue;
    let vec = cache[row.id];
    if (!vec && newlyComputed < maxNew) {
      try {
        vec = await embedder(row.imageUrl);
        cache[row.id] = vec;
        newlyComputed++;
      } catch {
        // Skip unreachable thumbnail URLs without failing the batch
      }
    }
    if (Array.isArray(vec) && vec.length > 0) {
      candidates.push({
        id: row.id,
        name: row.name,
        setName: row.setName,
        cardNumber: row.cardNumber,
        year: row.year,
        category: row.category,
        imageUrl: row.imageUrl,
        marketValueCents: row.marketValueCents,
        embedding: vec,
      });
    }
  }

  if (newlyComputed > 0) {
    saveEmbeddingCache(db, cache);
  }

  return {
    matches: rankVisualMatches(queryVector, candidates, options.topK ?? 5),
    indexedCount: candidates.length,
    totalWithImages: rows.length,
  };
}
