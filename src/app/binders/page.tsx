import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { BindersView } from "@/components/BindersView";
import { SetupRequiredView } from "@/components/settings/SetupRequiredView";
import { getDb } from "@/db";
import { collections } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { queryBinderStats } from "@/lib/bindersQuery";
import { getUserOnboardingState } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

export default async function BindersPage() {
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
  const allCollections = db
    .select()
    .from(collections)
    .where(eq(collections.userId, userId))
    .orderBy(asc(collections.name))
    .all();
  const statsByCollection = queryBinderStats(db, userId);

  return (
    <BindersView
      initialCollections={allCollections}
      initialStatsByCollection={statsByCollection}
    />
  );
}
