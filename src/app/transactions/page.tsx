import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { TransactionsView } from "@/components/TransactionsView";
import { SetupRequiredView } from "@/components/settings/SetupRequiredView";
import { getDb } from "@/db";
import { cards, sales } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { getUserOnboardingState } from "@/lib/onboarding";
import { calculateSalesSummary } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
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

  const saleRows = db
    .select()
    .from(sales)
    .where(eq(sales.userId, userId))
    .orderBy(desc(sales.soldAt))
    .all();

  const purchaseRows = db
    .select({
      id: cards.id,
      name: cards.name,
      setName: cards.setName,
      category: cards.category,
      status: cards.status,
      quantity: cards.quantity,
      costBasisCents: cards.costBasisCents,
      marketValueCents: cards.marketValueCents,
      createdAt: cards.createdAt,
    })
    .from(cards)
    .where(eq(cards.userId, userId))
    .orderBy(desc(cards.createdAt))
    .all()
    .filter((c) => c.status !== "wanted");

  const salesSummary = calculateSalesSummary(
    saleRows.map((r) => ({
      quantity: r.quantity,
      costBasisCents: r.costBasisCents,
      salePriceCents: r.salePriceCents,
      feesCents: r.feesCents,
      shippingCents: r.shippingCents,
    }))
  );

  // Include sold quantities in total historical purchased cost when card row was decremented/archived
  const activePurchasedCostCents = purchaseRows.reduce(
    (sum, c) => sum + (c.status === "sold" ? 0 : c.costBasisCents * c.quantity),
    0
  );
  const activePurchasedQty = purchaseRows.reduce(
    (sum, c) => sum + (c.status === "sold" ? 0 : c.quantity),
    0
  );
  const totalPurchasedCostCents = activePurchasedCostCents + salesSummary.totalCostBasisCents;
  const totalPurchasedQty = activePurchasedQty + salesSummary.totalQuantitySold;

  return (
    <TransactionsView
      initialSales={saleRows}
      initialSalesSummary={salesSummary}
      purchases={purchaseRows}
      totalPurchasedCostCents={totalPurchasedCostCents}
      totalPurchasedQty={totalPurchasedQty}
    />
  );
}
