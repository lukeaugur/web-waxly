import { asc, desc } from "drizzle-orm";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { cards, collections, priceSnapshots } from "@/db/schema";
import { calculateCardMomentum, type CardMomentum } from "@/lib/hygiene";
import { getLiquidationFeeConfig } from "@/lib/settings";
import { groupSnapshotsByCard } from "@/lib/snapshots";
import { calculateCardAth, type CardAthInfo } from "@/lib/tickerAndAth";

export const dynamic = "force-dynamic";

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; binder?: string; sort?: string }>;
}) {
  const params = await searchParams;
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

  const snapsByCard = groupSnapshotsByCard(allSnapshots);
  const momentumByCardId: Record<string, CardMomentum> = {};
  const athByCardId: Record<string, CardAthInfo> = {};
  for (const [cardId, snaps] of snapsByCard.entries()) {
    const m = calculateCardMomentum(snaps);
    if (m) momentumByCardId[cardId] = m;
  }
  for (const card of allCards) {
    const ath = calculateCardAth(card.marketValueCents, snapsByCard.get(card.id) ?? []);
    if (ath) athByCardId[card.id] = ath;
  }

  const feeConfig = getLiquidationFeeConfig(db);

  return (
    <CollectionView
      initialCards={allCards}
      collections={allCollections}
      initialCategory={params.category ?? "all"}
      initialBinder={params.binder ?? "all"}
      initialSort={params.sort ?? "recent"}
      feeConfig={feeConfig}
      momentumByCardId={momentumByCardId}
      athByCardId={athByCardId}
    />
  );
}
