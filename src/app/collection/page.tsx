import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CollectionView } from "@/components/CollectionView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { queryCardsPage } from "@/lib/cardsQuery";
import {
  parseCustomCategoriesSetting,
  resolveActiveCategories,
} from "@/lib/categories";
import { getEffectiveSetting } from "@/lib/settings";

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

  const ownedCategories = db
    .selectDistinct({ category: cards.category })
    .from(cards)
    .where(eq(cards.userId, userId))
    .all()
    .map((r) => r.category);
  const enabledRaw = getEffectiveSetting(db, "enabled_categories", userId).value;
  const customRaw = getEffectiveSetting(db, "custom_categories", userId).value;
  const customCategories = parseCustomCategoriesSetting(customRaw);
  const { activeCategories } = resolveActiveCategories({
    enabledCategoriesRaw: enabledRaw,
    ownedCategories,
  });

  return (
    <CollectionView
      initialCards={initialCards}
      initialTotal={initialTotal}
      collections={allCollections}
      initialCategory={initialCategory}
      initialBinder={initialBinder}
      initialSort={initialSort}
      activeCategories={activeCategories}
      customCategories={customCategories}
    />
  );
}
