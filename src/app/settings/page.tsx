import { redirect } from "next/navigation";
import { SettingsView } from "@/components/SettingsView";
import { getDb } from "@/db";
import { getLinkedAccounts, getServerSession, isGoogleAuthConfigured } from "@/lib/betterAuth";
import { getUserOnboardingState } from "@/lib/onboarding";
import { getPublicSettingsSnapshot } from "@/lib/settings";
import { getFeatureUsageStats } from "@/lib/usageStats";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await getServerSession();
  if (!session?.user) {
    redirect("/");
  }

  const userId = session.user.id;
  const db = getDb();
  const initialSettings = getPublicSettingsSnapshot(db, userId);
  const usageStats = getFeatureUsageStats(db, userId);
  const onboarding = getUserOnboardingState(db, userId);
  const linkedAccounts = getLinkedAccounts(userId);
  const googleEnabled = isGoogleAuthConfigured();
  const resolvedParams = searchParams ? await searchParams : undefined;

  return (
    <SettingsView
      initialSettings={initialSettings}
      usageStats={usageStats}
      needsSetup={onboarding.needsSetup}
      initialTab={resolvedParams?.tab}
      userName={session.user.name}
      userEmail={session.user.email}
      linkedAccounts={linkedAccounts}
      googleEnabled={googleEnabled}
    />
  );
}
