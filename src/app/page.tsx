import { asc, desc } from "drizzle-orm";
import { OverviewView } from "@/components/OverviewView";
import { getDb } from "@/db";
import { cards, collections, priceSnapshots, sales } from "@/db/schema";
import { calculateTopMovers } from "@/lib/analytics";
import { buildWeeklyDigest } from "@/lib/digest";
import { auditVaultHygiene } from "@/lib/hygiene";
import { DEFAULT_LIQUIDATION_CONFIG } from "@/lib/intelligence";
import { calculateSalesSummary } from "@/lib/portfolio";
import { buildPortfolioHistory } from "@/lib/portfolioHistory";
import { detectSellSignals } from "@/lib/sellSignals";
import { getEffectiveSetting } from "@/lib/settings";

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
  const initialSellSignals = detectSellSignals(allCards, allSnapshots);
  const initialHygiene = auditVaultHygiene(allCards);
  const initialWeeklyDigest = buildWeeklyDigest({
    history: initialHistory,
    cards: allCards,
    snapshots: allSnapshots,
    sellSignalsCount: initialSellSignals.length,
    staleSyncCount: initialHygiene.staleSyncCount,
  });

  const feePercentRaw = Number(getEffectiveSetting(db, "liquidation_fee_percent").value);
  const shippingCentsRaw = Number(
    getEffectiveSetting(db, "liquidation_shipping_cents").value
  );
  const feeConfig = {
    feeRatePercent: Number.isFinite(feePercentRaw)
      ? feePercentRaw
      : DEFAULT_LIQUIDATION_CONFIG.feeRatePercent,
    shippingPerCardCents: Number.isFinite(shippingCentsRaw)
      ? shippingCentsRaw
      : DEFAULT_LIQUIDATION_CONFIG.shippingPerCardCents,
  };

  return (
    <OverviewView
      initialCards={allCards}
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
