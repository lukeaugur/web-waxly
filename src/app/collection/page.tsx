import { asc, desc } from "drizzle-orm";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { DEFAULT_LIQUIDATION_CONFIG } from "@/lib/intelligence";
import { getEffectiveSetting } from "@/lib/settings";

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
    />
  );
}
