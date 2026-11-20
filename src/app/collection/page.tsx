import { asc, desc } from "drizzle-orm";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { calculateCardMomentum, type CardMomentum } from "@/lib/hygiene";
import { getLiquidationFeeConfig } from "@/lib/settings";
import {
  getCardAthMapFromDb,
  getRecentSnapshotsDays,
  groupSnapshotsByCard,
} from "@/lib/snapshots";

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

  const recentSnapshots = getRecentSnapshotsDays(db, 30);
  const snapsByCard = groupSnapshotsByCard(recentSnapshots);
  const momentumByCardId: Record<string, CardMomentum> = {};
  for (const [cardId, snaps] of snapsByCard.entries()) {
    const m = calculateCardMomentum(snaps);
    if (m) momentumByCardId[cardId] = m;
  }
  const athByCardId = getCardAthMapFromDb(db, allCards);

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
