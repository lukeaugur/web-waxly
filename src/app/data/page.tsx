import { and, count, eq, notInArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DataSyncView } from "@/components/DataSyncView";
import { SetupRequiredView } from "@/components/settings/SetupRequiredView";
import { getDb } from "@/db";
import { cards } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { NON_OWNED_STATUSES } from "@/lib/cardConstants";
import { getUserOnboardingState } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

export default async function DataSyncPage() {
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

  const ownedRow = db
    .select({ value: count() })
    .from(cards)
    .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
    .get();

  const soldRow = db
    .select({ value: count() })
    .from(cards)
    .where(and(eq(cards.userId, userId), eq(cards.status, "sold")))
    .get();

  return (
    <DataSyncView
      ownedCardCount={ownedRow?.value ?? 0}
      soldCardCount={soldRow?.value ?? 0}
    />
  );
}
