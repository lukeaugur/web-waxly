import { SettingsView } from "@/components/SettingsView";
import { getDb } from "@/db";
import { getPublicSettingsSnapshot } from "@/lib/settings";
import { getFeatureUsageStats } from "@/lib/usageStats";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const db = getDb();
  const initialSettings = getPublicSettingsSnapshot(db);
  const usageStats = getFeatureUsageStats(db);

  return <SettingsView initialSettings={initialSettings} usageStats={usageStats} />;
}
