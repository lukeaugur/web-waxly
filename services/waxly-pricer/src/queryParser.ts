export interface ParsedCardQuery {
  raw: string;
  normalized: string;
  year: string | null;
  cardNumber: string | null;
  grade: string | null;
  tokens: string[];
}

const NOISE_PATTERNS = [
  /\b(box|case|pack|blaster|mega|hobby|hanger|cello|fat pack)\b/i,
  /\b(break|razz|spot|pick your|pyt)\b/i,
  /\b(lot of|card lot|bulk|repack|mystery)\b/i,
  /\b(digital|code card|bunt|e-pack)\b/i,
  /\b(empty|wrapper|display only|proxy|custom art)\b/i,
];

/** Filters out sealed wax, breaks, lots, and digital/proxy listings from single-card comps. */
export function isNoiseListing(title: string): boolean {
  return NOISE_PATTERNS.some((re) => re.test(title));
}

/** Extracts year, #cardNumber, grade (PSA/BGS/SGC/CGC), and search tokens from Waxly's q string. */
export function parseCardQuery(raw: string): ParsedCardQuery {
  const trimmed = raw.trim();
  const yearMatch = trimmed.match(/\b(19\d{2}|20\d{2})\b/);
  const numMatch = trimmed.match(/#([A-Za-z0-9-]+)/);
  const gradeMatch = trimmed.match(/\b(PSA|BGS|SGC|CGC)\s*(\d+(?:\.\d+)?)\b/i);

  const normalized = trimmed.toLowerCase().replace(/\s+/g, " ");
  const tokens = normalized
    .replace(/[#(),]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  return {
    raw: trimmed,
    normalized,
    year: yearMatch ? yearMatch[1] : null,
    cardNumber: numMatch ? numMatch[1] : null,
    grade: gradeMatch ? `${gradeMatch[1].toUpperCase()} ${gradeMatch[2]}` : null,
    tokens,
  };
}

const SLAB_GRADE_RE = /\b(PSA|BGS|SGC|CGC)\s*(\d+(?:\.\d+)?)\b/i;

/**
 * Buckets comps by Raw vs. Graded so PSA 10 sales don't skew Raw card medians (and vice versa).
 */
export function filterSalesByGrade<T extends { title: string; grade: string | null }>(
  sales: T[],
  requestedGrade: string | null
): T[] {
  if (sales.length === 0) return sales;

  if (requestedGrade) {
    const target = requestedGrade.toUpperCase();
    const matched = sales.filter((s) => {
      const g = (s.grade ?? "").toUpperCase();
      const t = s.title.toUpperCase();
      return g.includes(target) || t.includes(target);
    });
    return matched.length > 0 ? matched : sales;
  }

  const rawOnly = sales.filter((s) => {
    const g = s.grade ?? "";
    return !SLAB_GRADE_RE.test(g) && !SLAB_GRADE_RE.test(s.title);
  });
  return rawOnly.length > 0 ? rawOnly : sales;
}
