import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { TransactionsView } from "@/components/TransactionsView";
import { SetupRequiredView } from "@/components/settings/SetupRequiredView";
import { getDb } from "@/db";
import { getServerSession } from "@/lib/betterAuth";
import { getUserOnboardingState } from "@/lib/onboarding";
import {
  queryTransactionsPage,
  queryTransactionsSummary,
} from "@/lib/transactionsQuery";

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

  const summary = queryTransactionsSummary(db, userId);
  const initialPage = queryTransactionsPage(db, {
    userId,
    tab: "all",
    limit: 25,
    offset: 0,
  });

  return (
    <TransactionsView
      initialSales={initialPage.sales}
      initialSalesSummary={summary.salesSummary}
      purchases={initialPage.purchases}
      totalPurchasedCostCents={summary.totalPurchasedCostCents}
      totalPurchasedQty={summary.totalPurchasedQty}
      initialActivity={initialPage.activity}
      initialCounts={initialPage.counts}
    />
  );
}
