import { asc, notInArray } from "drizzle-orm";
import { BindersView } from "@/components/BindersView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { queryBinderStats } from "@/lib/bindersQuery";
import { listMasterSets } from "@/lib/setCompletion";
import { NON_OWNED_STATUSES } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default function BindersPage() {
  const db = getDb();
  const allCollections = db.select().from(collections).orderBy(asc(collections.name)).all();
  const statsByCollection = queryBinderStats(db);
  const setCards = db
    .select({
      category: cards.category,
      setName: cards.setName,
      cardNumber: cards.cardNumber,
      name: cards.name,
      quantity: cards.quantity,
      marketValueCents: cards.marketValueCents,
      costBasisCents: cards.costBasisCents,
      status: cards.status,
    })
    .from(cards)
    .where(notInArray(cards.status, [...NON_OWNED_STATUSES]))
    .all();
  const masterSets = listMasterSets(db);

  return (
    <BindersView
      initialCollections={allCollections}
      initialStatsByCollection={statsByCollection}
      cards={setCards}
      initialMasterSets={masterSets}
    />
  );
}
