import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { collections } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { queryCardsPage } from "@/lib/cardsQuery";

export const dynamic = "force-dynamic";

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; binder?: string; sort?: string }>;
}) {
  const session = await getServerSession();
  if (!session?.user) {
    redirect("/");
  }

  const userId = session.user.id;
  const params = await searchParams;
  const db = getDb();
  const initialCategory = params.category ?? "all";
  const initialBinder = params.binder ?? "all";
  const initialSort = params.sort ?? "recent";

  const { cards: initialCards, total: initialTotal } = queryCardsPage(db, {
    userId,
    category: initialCategory,
    collectionId: initialBinder,
    sort: initialSort,
    limit: 50,
    offset: 0,
  });
  const allCollections = db
    .select()
    .from(collections)
    .where(eq(collections.userId, userId))
    .orderBy(asc(collections.name))
    .all();

  return (
    <CollectionView
      initialCards={initialCards}
      initialTotal={initialTotal}
      collections={allCollections}
      initialCategory={initialCategory}
      initialBinder={initialBinder}
      initialSort={initialSort}
    />
  );
}
