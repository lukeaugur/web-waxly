import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { catalogCardEmbeddings, catalogCards, catalogSets } from "@/db/schema";
import type { CardCategory } from "./validation";

export const CLIP_MODEL_ID = "Xenova/clip-vit-base-patch32";

export interface ClipCandidate {
  id: string;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  category: CardCategory;
  imageUrl: string | null;
  marketValueCents: number;
  embedding: ArrayLike<number>;
}

const embeddingMemoryCache = new WeakMap<object, Map<string, Float32Array>>();

function getDbEmbeddingMap(db: WaxlyDb): Map<string, Float32Array> {
  let map = embeddingMemoryCache.get(db);
  if (!map) {
    map = new Map();
    embeddingMemoryCache.set(db, map);
  }
  return map;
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
export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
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
  queryVector: ArrayLike<number>,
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

function parseEmbedding(
  db: WaxlyDb,
  cardId: string,
  blob: Buffer | null,
  rawJson: string | null
): Float32Array | null {
  const cache = getDbEmbeddingMap(db);
  const mem = cache.get(cardId);
  if (mem) return mem;

  if (blob && blob.byteLength >= 4 && blob.byteLength % 4 === 0) {
    const copy = new Uint8Array(blob).buffer;
    const vec = new Float32Array(copy);
    cache.set(cardId, vec);
    return vec;
  }

  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const vec = new Float32Array(parsed as number[]);
    cache.set(cardId, vec);
    return vec;
  } catch {
    return null;
  }
}

function upsertCardEmbedding(db: WaxlyDb, cardId: string, vec: number[], now: number) {
  const f32 = new Float32Array(vec);
  const buf = Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
  getDbEmbeddingMap(db).set(cardId, f32);
  db.insert(catalogCardEmbeddings)
    .values({
      cardId,
      modelId: CLIP_MODEL_ID,
      embeddingJson: "",
      embeddingBlob: buf,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: catalogCardEmbeddings.cardId,
      set: {
        modelId: CLIP_MODEL_ID,
        embeddingJson: "",
        embeddingBlob: buf,
        updatedAt: now,
      },
    })
    .run();
}

/**
 * Pre-indexes missing CLIP embeddings for installed `catalog_cards` thumbnails into
 * `catalog_card_embeddings` so visual matching stays fast without blocking scans.
 */
export async function preindexInstalledCatalogEmbeddings(
  db: WaxlyDb,
  options: {
    setId?: string;
    category?: CardCategory;
    limit?: number;
    embedder?: (input: string) => Promise<number[]>;
  } = {}
): Promise<{ indexed: number; skipped: number; remaining: number }> {
  const embedder = options.embedder ?? computeImageEmbedding;
  const limit = Math.max(1, Math.min(500, options.limit ?? 100));

  const conditions = [
    eq(catalogSets.installed, true),
    isNotNull(catalogCards.imageUrl),
    isNull(catalogCardEmbeddings.cardId),
  ];
  if (options.setId) conditions.push(eq(catalogCards.setId, options.setId));
  if (options.category) conditions.push(eq(catalogCards.category, options.category));

  const missingRows = db
    .select({
      id: catalogCards.id,
      imageUrl: catalogCards.imageUrl,
    })
    .from(catalogCards)
    .innerJoin(catalogSets, eq(catalogCards.setId, catalogSets.id))
    .leftJoin(catalogCardEmbeddings, eq(catalogCards.id, catalogCardEmbeddings.cardId))
    .where(and(...conditions))
    .all();

  const batch = missingRows.slice(0, limit);
  let indexed = 0;
  let skipped = 0;
  const CONCURRENCY = 4;

  for (let i = 0; i < batch.length; i += CONCURRENCY) {
    const chunk = batch.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (row) => {
        if (!row.imageUrl) {
          skipped++;
          return;
        }
        try {
          const vec = await embedder(row.imageUrl);
          upsertCardEmbedding(db, row.id, vec, Date.now());
          indexed++;
        } catch {
          skipped++;
        }
      })
    );
  }

  return {
    indexed,
    skipped,
    remaining: Math.max(0, missingRows.length - batch.length),
  };
}

/**
 * Matches a scanned card image against installed `catalog_cards` thumbnails using
 * local CPU ONNX CLIP embeddings (`Xenova/clip-vit-base-patch32`) stored in `catalog_card_embeddings`.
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
      embeddingBlob: catalogCardEmbeddings.embeddingBlob,
      embeddingJson: catalogCardEmbeddings.embeddingJson,
    })
    .from(catalogCards)
    .innerJoin(catalogSets, eq(catalogCards.setId, catalogSets.id))
    .leftJoin(catalogCardEmbeddings, eq(catalogCards.id, catalogCardEmbeddings.cardId))
    .where(and(...conditions))
    .all();

  if (rows.length === 0) {
    return { matches: [], indexedCount: 0, totalWithImages: 0 };
  }

  const queryDataUrl = imageBase64.startsWith("data:")
    ? imageBase64
    : `data:image/jpeg;base64,${imageBase64}`;
  const queryVector = await embedder(queryDataUrl);

  let newlyComputed = 0;
  const candidates: ClipCandidate[] = [];

  for (const row of rows) {
    if (!row.imageUrl) continue;
    let vec: ArrayLike<number> | null = parseEmbedding(
      db,
      row.id,
      row.embeddingBlob,
      row.embeddingJson
    );
    if (!vec && newlyComputed < maxNew) {
      try {
        const computed = await embedder(row.imageUrl);
        upsertCardEmbedding(db, row.id, computed, Date.now());
        vec = computed;
        newlyComputed++;
      } catch {
        // Skip unreachable thumbnail URLs without failing the scan
      }
    }
    if (vec) {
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

  return {
    matches: rankVisualMatches(queryVector, candidates, options.topK ?? 5),
    indexedCount: candidates.length,
    totalWithImages: rows.length,
  };
}
