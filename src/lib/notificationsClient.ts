export interface NotificationSummaryPayload {
  unreadCount?: number;
  unreadCardIds?: string[];
  notifications?: Array<{
    id: string;
    title: string;
    readAt: number | null;
    dismissedAt: number | null;
  }>;
}

let cachedPayload: NotificationSummaryPayload | null = null;
let inflightPromise: Promise<NotificationSummaryPayload | null> | null = null;

export function getCachedNotifications(): NotificationSummaryPayload | null {
  return cachedPayload;
}

export function setCachedNotifications(payload: NotificationSummaryPayload | null): void {
  cachedPayload = payload;
}

export function clearCachedNotifications(): void {
  cachedPayload = null;
  inflightPromise = null;
}

/**
 * Fetches `/api/notifications` once and deduplicates concurrent/StrictMode calls
 * without aborting in-flight requests on component remount.
 */
export function fetchNotificationsOnce(): Promise<NotificationSummaryPayload | null> {
  if (cachedPayload) return Promise.resolve(cachedPayload);
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch("/api/notifications")
    .then((res) => (res.ok ? (res.json() as Promise<NotificationSummaryPayload>) : null))
    .then((data) => {
      if (data && typeof data.unreadCount === "number") {
        cachedPayload = data;
      }
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}
