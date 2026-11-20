import { asc, desc } from "drizzle-orm";
import { OverviewView } from "@/components/OverviewView";
import { getDb } from "@/db";
import { cards, collections, priceSnapshots, sales } from "@/db/schema";
import { calculateTopMovers } from "@/lib/analytics";
import { calculateSalesSummary } from "@/lib/portfolio";
import { buildPortfolioHistory } from "@/lib/portfolioHistory";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const allCards = db.select().from(cards).orderBy(desc(cards.updatedAt)).all();
  const allCollections = db.select().from(collections).orderBy(asc(collections.name)).all();
  const allSnapshots = db
    .select({
      cardId: priceSnapshots.cardId,
      marketValueCents: priceSnapshots.marketValueCents,
      recordedAt: priceSnapshots.recordedAt,
    })
    .from(priceSnapshots)
    .orderBy(asc(priceSnapshots.recordedAt))
    .all();

  const allSales = db
    .select({
      quantity: sales.quantity,
      costBasisCents: sales.costBasisCents,
      salePriceCents: sales.salePriceCents,
    })
    .from(sales)
    .all();

  const initialHistory = buildPortfolioHistory(allCards, allSnapshots);
  const initialSalesSummary = calculateSalesSummary(allSales);
  const initialTopMovers = calculateTopMovers(allCards, allSnapshots, 30);

  return (
    <OverviewView
      initialCards={allCards}
      collections={allCollections}
      initialHistory={initialHistory}
      initialSalesSummary={initialSalesSummary}
      initialTopMovers={initialTopMovers}
    />
  );
}
