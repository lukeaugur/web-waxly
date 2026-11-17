import { SettingsView } from "@/components/SettingsView";
import { getDb } from "@/db";
import { getPublicSettingsSnapshot } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const db = getDb();
  const initialSettings = getPublicSettingsSnapshot(db);

  return <SettingsView initialSettings={initialSettings} />;
}
