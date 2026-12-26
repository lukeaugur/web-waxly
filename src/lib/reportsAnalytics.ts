import type { CardRow, SaleRow } from "@/db/schema";
import { BUY_THESIS_LABELS, getCategoryLabel, type BuyThesis } from "@/lib/cardConstants";
import { buildCardIdentityKey } from "@/lib/duplicates";

export interface RoiScorecardRow {
  key: string;
  label: string;
  cardCount: number;
  totalQuantity: number;
  costBasisCents: number;
  marketValueCents: number;
  unrealizedPnlCents: number;
  unrealizedPct: number | null;
  realizedPnlCents: number;
}

export interface DuplicateGroupRow {
  key: string;
  name: string;
  setName: string;
  cardNumber: string;
  category: string;
  totalQuantity: number;
  rowCount: number;
  unitMarketValueCents: number;
  excessValueCents: number;
  locations: string[];
  primaryCardId: string;
}

export type HealthIssueKey = "missing_image" | "unknown_cost" | "zero_market" | "stale_sync";

export interface VaultHealthRow {
  cardId: string;
  name: string;
  setName: string;
  category: string;
  marketValueCents: number;
  issues: HealthIssueKey[];
}

const DAY_MS = 86_400_000;

function computeUnrealizedPct(marketCents: number, costCents: number): number | null {
  if (costCents <= 0) return null;
  return Number((((marketCents - costCents) / costCents) * 100).toFixed(1));
}

function buildGroupedRoi(
  cards: CardRow[],
  sales: SaleRow[],
  getCardGroup: (c: CardRow) => { key: string; label: string },
  getSaleGroup?: (s: SaleRow) => { key: string; label: string }
): RoiScorecardRow[] {
  const map = new Map<
    string,
    {
      key: string;
      label: string;
      cardCount: number;
      totalQuantity: number;
      costBasisCents: number;
      marketValueCents: number;
      trackedCostCents: number;
      trackedMarketCents: number;
      realizedPnlCents: number;
    }
  >();

  const ensure = (key: string, label: string) => {
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        label,
        cardCount: 0,
        totalQuantity: 0,
        costBasisCents: 0,
        marketValueCents: 0,
        trackedCostCents: 0,
        trackedMarketCents: 0,
        realizedPnlCents: 0,
      };
      map.set(key, row);
    }
    return row;
  };

  for (const card of cards) {
    const { key, label } = getCardGroup(card);
    const row = ensure(key, label);
    const qty = Math.max(0, card.quantity);
    const cost = Math.max(0, card.costBasisCents) * qty;
    const market = Math.max(0, card.marketValueCents) * qty;
    row.cardCount += 1;
    row.totalQuantity += qty;
    row.costBasisCents += cost;
    row.marketValueCents += market;
    if (card.costBasisSource !== "unknown" || card.costBasisCents > 0) {
      row.trackedCostCents += cost;
      row.trackedMarketCents += market;
    }
  }

  if (getSaleGroup) {
    for (const sale of sales) {
      const { key, label } = getSaleGroup(sale);
      const row = ensure(key, label);
      const proceeds = sale.salePriceCents * sale.quantity;
      const cost = sale.costBasisCents * sale.quantity;
      const fees = Math.max(0, sale.feesCents ?? 0) + Math.max(0, sale.shippingCents ?? 0);
      row.realizedPnlCents += proceeds - cost - fees;
    }
  }

  return Array.from(map.values())
    .map((r) => {
      const unrealizedPnlCents = r.trackedMarketCents - r.trackedCostCents;
      return {
        key: r.key,
        label: r.label,
        cardCount: r.cardCount,
        totalQuantity: r.totalQuantity,
        costBasisCents: r.costBasisCents,
        marketValueCents: r.marketValueCents,
        unrealizedPnlCents,
        unrealizedPct: computeUnrealizedPct(r.trackedMarketCents, r.trackedCostCents),
        realizedPnlCents: r.realizedPnlCents,
      };
    })
    .sort((a, b) => b.marketValueCents - a.marketValueCents);
}

/** Builds ROI scorecards grouped by category, binder/vault, and buy thesis. */
export function buildRoiScorecards(
  cards: CardRow[],
  sales: SaleRow[],
  collectionNamesById: Record<string, string>
): {
  byCategory: RoiScorecardRow[];
  byBinder: RoiScorecardRow[];
  byThesis: RoiScorecardRow[];
} {
  const byCategory = buildGroupedRoi(
    cards,
    sales,
    (c) => ({ key: c.category, label: getCategoryLabel(c.category) }),
    (s) => ({ key: s.category, label: getCategoryLabel(s.category) })
  );

  const byBinder = buildGroupedRoi(cards, sales, (c) => {
    const id = c.collectionId ?? "unassigned";
    return {
      key: id,
      label: c.collectionId ? (collectionNamesById[c.collectionId] ?? "Unassigned") : "Loose / Unassigned",
    };
  });

  const byThesis = buildGroupedRoi(
    cards,
    sales,
    (c) => {
      const raw = (c.buyThesis ?? "").trim();
      const label = raw ? (BUY_THESIS_LABELS[raw as BuyThesis] ?? raw) : "Untagged";
      return { key: raw || "untagged", label };
    },
    (s) => {
      const raw = (s.buyThesis ?? "").trim();
      const label = raw ? (BUY_THESIS_LABELS[raw as BuyThesis] ?? raw) : "Untagged";
      return { key: raw || "untagged", label };
    }
  );

  return { byCategory, byBinder, byThesis };
}

/** Finds all logical card identities with total quantity > 1, sorted by excess value. */
export function buildDuplicateReport(
  cards: CardRow[],
  collectionNamesById: Record<string, string>
): DuplicateGroupRow[] {
  const groups = new Map<
    string,
    {
      name: string;
      setName: string;
      cardNumber: string;
      category: string;
      totalQuantity: number;
      rowCount: number;
      maxUnitValueCents: number;
      locations: Set<string>;
      primaryCardId: string;
    }
  >();

  for (const card of cards) {
    // Group identical variants across binders (so collectionId is omitted from the key)
    // while keeping different finishes, parallels, grades, and cert numbers separate.
    const key = buildCardIdentityKey({
      category: card.category,
      name: card.name,
      setName: card.setName,
      cardNumber: card.cardNumber,
      condition: card.condition,
      collectionId: null,
      gradeCompany: card.gradeCompany,
      gradeValue: card.gradeValue,
      certNumber: card.certNumber,
      attributes: card.attributes,
    });
    const loc = card.collectionId
      ? (collectionNamesById[card.collectionId] ?? "Unassigned")
      : "Loose / Unassigned";

    let g = groups.get(key);
    if (!g) {
      g = {
        name: card.name,
        setName: card.setName,
        cardNumber: card.cardNumber,
        category: card.category,
        totalQuantity: 0,
        rowCount: 0,
        maxUnitValueCents: card.marketValueCents,
        locations: new Set(),
        primaryCardId: card.id,
      };
      groups.set(key, g);
    }
    g.totalQuantity += Math.max(0, card.quantity);
    g.rowCount += 1;
    if (card.marketValueCents > g.maxUnitValueCents) {
      g.maxUnitValueCents = card.marketValueCents;
      g.primaryCardId = card.id;
    }
    g.locations.add(loc);
  }

  return Array.from(groups.entries())
    .filter(([, g]) => g.totalQuantity > 1)
    .map(([key, g]) => ({
      key,
      name: g.name,
      setName: g.setName,
      cardNumber: g.cardNumber,
      category: g.category,
      totalQuantity: g.totalQuantity,
      rowCount: g.rowCount,
      unitMarketValueCents: g.maxUnitValueCents,
      excessValueCents: (g.totalQuantity - 1) * Math.max(0, g.maxUnitValueCents),
      locations: Array.from(g.locations).sort(),
      primaryCardId: g.primaryCardId,
    }))
    .sort((a, b) => b.excessValueCents - a.excessValueCents);
}

/** Audits owned cards for missing artwork, unknown cost basis, $0 market value, and stale syncs. */
export function buildVaultHealthAudit(
  cards: CardRow[],
  options: { staleDays?: number; nowMs?: number } = {}
): {
  rows: VaultHealthRow[];
  counts: Record<HealthIssueKey, number>;
} {
  const staleCutoffMs = (options.nowMs ?? Date.now()) - (options.staleDays ?? 30) * DAY_MS;
  const counts: Record<HealthIssueKey, number> = {
    missing_image: 0,
    unknown_cost: 0,
    zero_market: 0,
    stale_sync: 0,
  };
  const rows: VaultHealthRow[] = [];

  for (const card of cards) {
    const issues: HealthIssueKey[] = [];
    if (!card.imageUrl) {
      issues.push("missing_image");
      counts.missing_image += 1;
    }
    if (card.costBasisSource === "unknown" && card.costBasisCents <= 0) {
      issues.push("unknown_cost");
      counts.unknown_cost += 1;
    }
    if (card.marketValueCents <= 0) {
      issues.push("zero_market");
      counts.zero_market += 1;
    }
    if (card.lastPriceSyncAt !== null && card.lastPriceSyncAt < staleCutoffMs) {
      issues.push("stale_sync");
      counts.stale_sync += 1;
    }
    if (issues.length > 0) {
      rows.push({
        cardId: card.id,
        name: card.name,
        setName: card.setName,
        category: card.category,
        marketValueCents: card.marketValueCents,
        issues,
      });
    }
  }

  rows.sort((a, b) => b.issues.length - a.issues.length || b.marketValueCents - a.marketValueCents);
  return { rows, counts };
}
