import { LoginView } from "@/components/LoginView";
import { NotificationsView } from "@/components/NotificationsView";
import { getDb } from "@/db";
import { getServerSession, isGoogleAuthConfigured } from "@/lib/betterAuth";
import { generateAndSyncUserNotifications, listUserNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ cardId?: string }>;
}) {
  const session = await getServerSession();
  if (!session?.user) {
    return <LoginView googleEnabled={isGoogleAuthConfigured()} />;
  }

  const userId = session.user.id;
  const resolvedParams = await searchParams;
  const initialCardId = resolvedParams.cardId?.trim() || "";

  const db = getDb();
  generateAndSyncUserNotifications(db, userId);
  const feed = listUserNotifications(db, userId);

  return (
    <NotificationsView
      initialNotifications={feed.notifications}
      initialUnreadCount={feed.unreadCount}
      initialCardId={initialCardId}
    />
  );
}
