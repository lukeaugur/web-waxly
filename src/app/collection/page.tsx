import { asc, desc } from "drizzle-orm";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { cards, collections, priceSnapshots } from "@/db/schema";
import { calculateCardMomentum, type CardMomentum } from "@/lib/hygiene";
import { DEFAULT_LIQUIDATION_CONFIG } from "@/lib/intelligence";
import { getEffectiveSetting } from "@/lib/settings";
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

  const snapsByCard = new Map<string, Array<{ marketValueCents: number; recordedAt: number }>>();
  for (const s of allSnapshots) {
    const arr = snapsByCard.get(s.cardId);
    if (arr) arr.push(s);
    else snapsByCard.set(s.cardId, [s]);
  }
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
