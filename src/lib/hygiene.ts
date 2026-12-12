export interface MomentumSnapshotInput {
  marketValueCents: number;
  recordedAt: number;
}

export interface CardMomentum {
  direction: "rising" | "cooling" | "flat";
  label: "Rising" | "Cooling" | "Flat";
  deltaPercent: number;
}

const DAY_MS = 86_400_000;

export function calculateCardMomentum(
  snapshots: MomentumSnapshotInput[],
  nowMs: number = Date.now()
): CardMomentum | null {
  if (snapshots.length < 2) return null;

  const thirtyDaysAgo = nowMs - 30 * DAY_MS;
  const sevenDaysAgo = nowMs - 7 * DAY_MS;

  const in30d = snapshots.filter((s) => s.recordedAt >= thirtyDaysAgo && s.marketValueCents > 0);
  const in7d = in30d.filter((s) => s.recordedAt >= sevenDaysAgo);

  if (in30d.length < 2 || in7d.length === 0) return null;

  const older = in30d.filter((s) => s.recordedAt < sevenDaysAgo);
  const baselinePool = older.length > 0 ? older : in30d;
  const baselineAvg =
    baselinePool.reduce((sum, s) => sum + s.marketValueCents, 0) / baselinePool.length;
  const avg7 = in7d.reduce((sum, s) => sum + s.marketValueCents, 0) / in7d.length;

  if (baselineAvg <= 0) return null;

  const pct = Number((((avg7 - baselineAvg) / baselineAvg) * 100).toFixed(1));
  if (pct >= 3) {
    return { direction: "rising", label: "Rising", deltaPercent: pct };
  }
  if (pct <= -3) {
    return { direction: "cooling", label: "Cooling", deltaPercent: pct };
  }
  return { direction: "flat", label: "Flat", deltaPercent: pct };
}

export type HygieneIssue = "zero_cost" | "zero_market" | "stale_sync";

export interface HygieneCardInput {
  id: string;
  name: string;
  costBasisCents: number;
  costBasisSource?: string;
  marketValueCents: number;
  lastPriceSyncAt: number | null;
}

export interface HygieneItem {
  cardId: string;
  name: string;
  issues: HygieneIssue[];
}

export interface VaultHygieneReport {
  zeroCostCount: number;
  zeroMarketCount: number;
  staleSyncCount: number;
  items: HygieneItem[];
}

export function auditVaultHygiene(
  cards: HygieneCardInput[],
  nowMs: number = Date.now()
): VaultHygieneReport {
  const staleCutoff = nowMs - 30 * DAY_MS;
  let zeroCostCount = 0;
  let zeroMarketCount = 0;
  let staleSyncCount = 0;
  const items: HygieneItem[] = [];

  for (const card of cards) {
    const issues: HygieneIssue[] = [];
    if (card.costBasisCents <= 0 && card.costBasisSource !== "pulled") {
      zeroCostCount++;
      issues.push("zero_cost");
    }
    if (card.marketValueCents <= 0) {
      zeroMarketCount++;
      issues.push("zero_market");
    }
    if (!card.lastPriceSyncAt || card.lastPriceSyncAt < staleCutoff) {
      staleSyncCount++;
      issues.push("stale_sync");
    }

    if (issues.length > 0) {
      items.push({ cardId: card.id, name: card.name, issues });
    }
  }

  return {
    zeroCostCount,
    zeroMarketCount,
    staleSyncCount,
    items: items.slice(0, 8),
  };
}
