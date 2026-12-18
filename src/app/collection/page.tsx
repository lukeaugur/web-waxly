import { and, asc, eq, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CollectionView } from "@/components/CollectionView";
import { SetupRequiredView } from "@/components/settings/SetupRequiredView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { queryCardsPage } from "@/lib/cardsQuery";
import { getUserOnboardingState } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; binder?: string; sort?: string; cardId?: string }>;
}) {
  const session = await getServerSession();
  if (!session?.user) {
    redirect("/");
  }

  const userId = session.user.id;
  const db = getDb();
  const onboarding = getUserOnboardingState(db, userId);
  if (onboarding.needsSetup) {
    return (
      <AppShell
        title="Get Started"
        subtitle="Configure your TCG, Sports, and Entertainment categories to begin"
        needsSetup
      >
        <SetupRequiredView />
      </AppShell>
    );
  }

  const params = await searchParams;
  const initialCategory = params.category ?? "all";
  const initialBinder = params.binder ?? "all";
  const initialSort = params.sort ?? "recent";
  const requestedCardId = params.cardId?.trim() || "";

  const { cards: initialCards, total: initialTotal } = queryCardsPage(db, {
    userId,
    category: initialCategory,
    collectionId: initialBinder,
    sort: initialSort,
    limit: 50,
    offset: 0,
  });
  const requestedCard = requestedCardId
    ? initialCards.find((c) => c.id === requestedCardId) ??
      db
        .select()
        .from(cards)
        .where(
          and(
            eq(cards.id, requestedCardId),
            eq(cards.userId, userId),
            ne(cards.status, "sold")
          )
        )
        .get() ??
      null
    : null;
  if (requestedCardId && !requestedCard) {
    const soldCard = db
      .select({ id: cards.id })
      .from(cards)
      .where(
        and(eq(cards.id, requestedCardId), eq(cards.userId, userId), eq(cards.status, "sold"))
      )
      .get();
    if (soldCard) {
      redirect("/transactions");
    }
  }
  const initialDetailCard = requestedCard;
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
      initialDetailCard={initialDetailCard}
      activeCategories={onboarding.activeCategories}
      customCategories={onboarding.customCategories}
    />
  );
}
