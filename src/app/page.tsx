import { asc, desc, notInArray } from "drizzle-orm";
import { OverviewView } from "@/components/OverviewView";
import { getDb } from "@/db";
import { cards, collections, sales } from "@/db/schema";
import { calculateTopMovers } from "@/lib/analytics";
import { buildWeeklyDigest } from "@/lib/digest";
import { auditVaultHygiene } from "@/lib/hygiene";
import { calculateSalesSummary } from "@/lib/portfolio";
import { queryPortfolioSummarySql } from "@/lib/portfolioQuery";
import { getOrBackfillPortfolioHistory } from "@/lib/portfolioHistory";
import { detectSellSignals } from "@/lib/sellSignals";
import { getLiquidationFeeConfig } from "@/lib/settings";
import { getRecentSnapshotsDays } from "@/lib/snapshots";
import { NON_OWNED_STATUSES } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const allCards = db
    .select()
    .from(cards)
    .where(notInArray(cards.status, [...NON_OWNED_STATUSES]))
    .orderBy(desc(cards.updatedAt))
    .all();
  const allCollections = db.select().from(collections).orderBy(asc(collections.name)).all();
  const recentSnapshots = getRecentSnapshotsDays(db, 45);

  const allSales = db
    .select({
      quantity: sales.quantity,
      costBasisCents: sales.costBasisCents,
      salePriceCents: sales.salePriceCents,
      feesCents: sales.feesCents,
      shippingCents: sales.shippingCents,
    })
    .from(sales)
    .all();

  const initialSummary = queryPortfolioSummarySql(db);
  const initialHistory = getOrBackfillPortfolioHistory(db);
  const initialSalesSummary = calculateSalesSummary(allSales);
  const initialTopMovers = calculateTopMovers(allCards, recentSnapshots, 30);
  const initialSellSignals = detectSellSignals(allCards, recentSnapshots);
  const initialHygiene = auditVaultHygiene(allCards);
  const initialWeeklyDigest = buildWeeklyDigest({
    history: initialHistory,
    cards: allCards,
    snapshots: recentSnapshots,
    sellSignalsCount: initialSellSignals.length,
    staleSyncCount: initialHygiene.staleSyncCount,
  });

  const feeConfig = getLiquidationFeeConfig(db);

  return (
    <OverviewView
      initialCards={allCards}
      initialSummary={initialSummary}
      collections={allCollections}
      initialHistory={initialHistory}
      initialSalesSummary={initialSalesSummary}
      initialTopMovers={initialTopMovers}
      initialSellSignals={initialSellSignals}
      initialHygiene={initialHygiene}
      initialWeeklyDigest={initialWeeklyDigest}
      feeConfig={feeConfig}
    />
  );
}
