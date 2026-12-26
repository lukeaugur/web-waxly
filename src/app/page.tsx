import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { LoginView } from "@/components/LoginView";
import { OverviewView } from "@/components/OverviewView";
import { getDb } from "@/db";
import { cards, collections, sales } from "@/db/schema";
import { getServerSession, isGoogleAuthConfigured } from "@/lib/betterAuth";
import { auditVaultHygiene } from "@/lib/hygiene";
import { buildMonthlyCashFlow, buildPriceTierBreakdown } from "@/lib/dashboardAnalytics";
import { calculateSalesSummary } from "@/lib/portfolio";
import { queryPortfolioSummarySql } from "@/lib/portfolioQuery";
import { getOrBackfillPortfolioHistory } from "@/lib/portfolioHistory";
import { detectSellSignals } from "@/lib/sellSignals";
import {
  parseCustomCategoriesSetting,
  resolveActiveCategories,
} from "@/lib/categories";
import { getEffectiveSetting } from "@/lib/settings";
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
      soldAt: sales.soldAt,
    })
    .from(sales)
    .where(eq(sales.userId, userId))
    .all();

  const enabledRaw = getEffectiveSetting(db, "enabled_categories", userId).value;
  const customRaw = getEffectiveSetting(db, "custom_categories", userId).value;
  const customCategories = parseCustomCategoriesSetting(customRaw);
  const ownedCategories = Array.from(new Set(allCards.map((c) => c.category)));
  const { activeCategories, needsOnboarding } = resolveActiveCategories({
    enabledCategoriesRaw: enabledRaw,
    ownedCategories,
  });

  const initialSummary = queryPortfolioSummarySql(db, userId, activeCategories);
  const initialHistory = getOrBackfillPortfolioHistory(db, undefined, userId);
  const initialSalesSummary = calculateSalesSummary(allSales);
  const initialSellSignals = detectSellSignals(allCards, recentSnapshots);
  const initialHygiene = auditVaultHygiene(allCards);
  const initialCashFlow = buildMonthlyCashFlow(allCards, allSales);
  const initialPriceTiers = buildPriceTierBreakdown(allCards);

  // Keep variant identity attributes intact (without notes/blobs) so Dashboard duplicate checks stay accurate.
  const slimCards = allCards.map((c) => ({ ...c, notes: "" }));
  const initialRecentCards = slimCards.slice(0, 5);

  return (
    <OverviewView
      initialCards={slimCards}
      initialSummary={initialSummary}
      initialRecentCards={initialRecentCards}
      collections={allCollections}
      initialHistory={initialHistory}
      initialSalesSummary={initialSalesSummary}
      initialSellSignals={initialSellSignals}
      initialHygiene={initialHygiene}
      initialCashFlow={initialCashFlow}
      initialPriceTiers={initialPriceTiers}
      needsCategoryOnboarding={needsOnboarding}
      activeCategories={activeCategories}
      customCategories={customCategories}
    />
  );
}
