import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { LoginView } from "@/components/LoginView";
import { OverviewView } from "@/components/OverviewView";
import { getDb } from "@/db";
import { cards, collections, sales } from "@/db/schema";
import { calculateTopMovers } from "@/lib/analytics";
import { getServerSession, isGoogleAuthConfigured } from "@/lib/betterAuth";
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

export default async function HomePage() {
  const session = await getServerSession();
  if (!session?.user) {
    return <LoginView googleEnabled={isGoogleAuthConfigured()} />;
  }

  const userId = session.user.id;
  const db = getDb();
  const allCards = db
    .select()
    .from(cards)
    .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
    .orderBy(desc(cards.updatedAt))
    .all();
  const allCollections = db
    .select()
    .from(collections)
    .where(eq(collections.userId, userId))
    .orderBy(asc(collections.name))
    .all();
  const recentSnapshots = getRecentSnapshotsDays(
    db,
    45,
    undefined,
    allCards.map((c) => c.id)
  );

  const allSales = db
    .select({
      quantity: sales.quantity,
      costBasisCents: sales.costBasisCents,
      salePriceCents: sales.salePriceCents,
      feesCents: sales.feesCents,
      shippingCents: sales.shippingCents,
    })
    .from(sales)
    .where(eq(sales.userId, userId))
    .all();

  const initialSummary = queryPortfolioSummarySql(db, userId);
  const initialHistory = getOrBackfillPortfolioHistory(db, undefined, userId);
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

  const feeConfig = getLiquidationFeeConfig(db, userId);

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
