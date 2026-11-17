import { asc, desc } from "drizzle-orm";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";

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

  return (
    <CollectionView
      initialCards={allCards}
      collections={allCollections}
      initialCategory={params.category ?? "all"}
      initialBinder={params.binder ?? "all"}
      initialSort={params.sort ?? "recent"}
    />
  );
}
