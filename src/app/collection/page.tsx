import { asc } from "drizzle-orm";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { collections } from "@/db/schema";
import { queryCardsPage } from "@/lib/cardsQuery";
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
  const initialCategory = params.category ?? "all";
  const initialBinder = params.binder ?? "all";
  const initialSort = params.sort ?? "recent";

  const { cards: initialCards, total: initialTotal } = queryCardsPage(db, {
    category: initialCategory,
    collectionId: initialBinder,
    sort: initialSort,
    limit: 50,
    offset: 0,
  });
  const allCollections = db.select().from(collections).orderBy(asc(collections.name)).all();

  const recentSnapshots = getRecentSnapshotsDays(
    db,
    30,
    undefined,
    initialCards.map((c) => c.id)
  );
  const snapsByCard = groupSnapshotsByCard(recentSnapshots);
  const momentumByCardId: Record<string, CardMomentum> = {};
  for (const card of initialCards) {
    const snaps = snapsByCard.get(card.id);
    if (!snaps) continue;
    const m = calculateCardMomentum(snaps);
    if (m) momentumByCardId[card.id] = m;
  }
  const athByCardId = getCardAthMapFromDb(db, initialCards);
  const feeConfig = getLiquidationFeeConfig(db);

  return (
    <CollectionView
      initialCards={initialCards}
      initialTotal={initialTotal}
      collections={allCollections}
      initialCategory={initialCategory}
      initialBinder={initialBinder}
      initialSort={initialSort}
      feeConfig={feeConfig}
      momentumByCardId={momentumByCardId}
      athByCardId={athByCardId}
    />
  );
}
