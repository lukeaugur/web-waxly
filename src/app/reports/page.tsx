import { redirect } from "next/navigation";
import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { ReportsView } from "@/components/ReportsView";
import { SetupRequiredView } from "@/components/settings/SetupRequiredView";
import { getDb } from "@/db";
import { cards, collections, sales } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { getUserOnboardingState } from "@/lib/onboarding";
import { NON_OWNED_STATUSES } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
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

  const ownedCards = db
    .select()
    .from(cards)
    .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
    .orderBy(desc(cards.marketValueCents))
    .all();

  const userCollections = db
    .select()
    .from(collections)
    .where(eq(collections.userId, userId))
    .orderBy(asc(collections.name))
    .all();

  const userSales = db
    .select()
    .from(sales)
    .where(eq(sales.userId, userId))
    .orderBy(desc(sales.soldAt))
    .all();

  const cardCreatedAtRows = db
    .select({ id: cards.id, createdAt: cards.createdAt })
    .from(cards)
    .where(eq(cards.userId, userId))
    .all();

  const cardCreatedAtById = new Map<string, number>();
  for (const row of cardCreatedAtRows) {
    cardCreatedAtById.set(row.id, row.createdAt);
  }

  // Attribute remaining owned inventory cost basis + sold units' cost basis to purchase year
  const purchasesByYear: Record<number, number> = {};
  for (const card of ownedCards) {
    const year = new Date(card.createdAt).getUTCFullYear();
    const cost = Math.max(0, card.costBasisCents) * Math.max(0, card.quantity);
    purchasesByYear[year] = (purchasesByYear[year] ?? 0) + cost;
  }
  for (const sale of userSales) {
    const purchaseTs = (sale.cardId ? cardCreatedAtById.get(sale.cardId) : undefined) ?? sale.soldAt;
    const year = new Date(purchaseTs).getUTCFullYear();
    const cost = Math.max(0, sale.costBasisCents) * Math.max(0, sale.quantity);
    purchasesByYear[year] = (purchasesByYear[year] ?? 0) + cost;
  }

  const collectionNamesById: Record<string, string> = {};
  for (const col of userCollections) {
    collectionNamesById[col.id] = col.name;
  }

  return (
    <ReportsView
      cards={ownedCards}
      sales={userSales}
      collectionNamesById={collectionNamesById}
      purchasesByYear={purchasesByYear}
    />
  );
}
