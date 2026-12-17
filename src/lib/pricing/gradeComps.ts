import { fetch130PointSoldCents, fetchPsaAprCents } from "@/lib/pricing/sportsSources";

export interface GradeCompResult {
  cents: number | null;
  sampleCount: number;
  source: string | null;
  cached: boolean;
}

const GRADE_COMP_CACHE_TTL_MS = 10 * 60 * 1000;
const GRADE_COMP_CACHE_MAX_ENTRIES = 200;
const gradeCompCache = new Map<
  string,
  { value: Omit<GradeCompResult, "cached">; expiresAt: number }
>();

export function clearGradeCompCache(): void {
  gradeCompCache.clear();
}

function medianCents(samples: number[]): number | null {
  const valid = samples.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1
    ? valid[mid]
    : Math.round((valid[mid - 1] + valid[mid]) / 2);
}

/** Fetches PSA 9/10 sold comps with a bounded 10-minute in-memory TTL cache. */
export async function fetchGradeCompCents(query: string): Promise<GradeCompResult> {
  const cacheKey = query.trim().toLowerCase();
  const now = Date.now();
  const cachedEntry = gradeCompCache.get(cacheKey);
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return { ...cachedEntry.value, cached: true };
  }
  if (cachedEntry) {
    gradeCompCache.delete(cacheKey);
  }

  let result: Omit<GradeCompResult, "cached"> = {
    cents: null,
    sampleCount: 0,
    source: null,
  };
  const soldSamples = await fetch130PointSoldCents(query).catch(() => []);
  const soldMedian = medianCents(soldSamples);
  if (soldMedian !== null) {
    result = { cents: soldMedian, sampleCount: soldSamples.length, source: "130point" };
  } else {
    const aprSamples = await fetchPsaAprCents(query).catch(() => []);
    const aprMedian = medianCents(aprSamples);
    if (aprMedian !== null) {
      result = { cents: aprMedian, sampleCount: aprSamples.length, source: "PSA APR" };
    }
  }

  if (gradeCompCache.size >= GRADE_COMP_CACHE_MAX_ENTRIES) {
    const oldestKey = gradeCompCache.keys().next().value;
    if (oldestKey !== undefined) {
      gradeCompCache.delete(oldestKey);
    }
  }
  gradeCompCache.set(cacheKey, {
    value: result,
    expiresAt: now + GRADE_COMP_CACHE_TTL_MS,
  });

  return { ...result, cached: false };
}
