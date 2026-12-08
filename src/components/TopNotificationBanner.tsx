"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { BellRing, CheckCircle2, X } from "lucide-react";

const DISMISSED_STORAGE_KEY = "waxly.topNotificationBanner.dismissedSignature";
const DISMISSED_EVENT = "waxly:top-banner-dismissed";

function subscribeDismissedSignature(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(DISMISSED_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(DISMISSED_EVENT, callback);
  };
}

function getDismissedSignatureSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(DISMISSED_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getDismissedSignatureServerSnapshot(): string | null {
  return null;
}

export interface TopNotificationBannerProps {
  unreadCount: number;
  latestUnreadId?: string | null;
  latestUnreadTitle?: string | null;
  pathname: string;
  onMarkAllRead?: () => void | Promise<void>;
}

export function getBannerSignature(unreadCount: number, latestUnreadId?: string | null): string {
  if (unreadCount > 0) {
    return `unread:${unreadCount}:${latestUnreadId ?? "none"}`;
  }
  return "empty";
}

export function TopNotificationBanner({
  unreadCount,
  latestUnreadId = null,
  latestUnreadTitle = null,
  pathname,
  onMarkAllRead,
}: TopNotificationBannerProps) {
  const signature = useMemo(
    () => getBannerSignature(unreadCount, latestUnreadId),
    [unreadCount, latestUnreadId]
  );

  const dismissedSignature = useSyncExternalStore(
    subscribeDismissedSignature,
    getDismissedSignatureSnapshot,
    getDismissedSignatureServerSnapshot
  );
  const [markingRead, setMarkingRead] = useState(false);

  const isDismissed = dismissedSignature === signature;
  const hasUnread = unreadCount > 0;
  const onNotificationsPage =
    pathname === "/notifications" || pathname.startsWith("/notifications/");

  function handleDismiss() {
    try {
      window.localStorage.setItem(DISMISSED_STORAGE_KEY, signature);
      window.dispatchEvent(new Event(DISMISSED_EVENT));
    } catch {
      // Ignore storage errors
    }
  }

  async function handleMarkAllRead() {
    if (!onMarkAllRead || markingRead) return;
    setMarkingRead(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingRead(false);
    }
  }

  const unreadSummary =
    unreadCount === 1 ? "1 unread notification" : `${unreadCount} unread notifications`;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={isDismissed}
      data-state={isDismissed ? "dismissed" : hasUnread ? "unread" : "empty"}
      className={`overflow-hidden transition-all duration-200 ease-out ${
        isDismissed
          ? "pointer-events-none max-h-0 -translate-y-1 border-b-0 opacity-0"
          : hasUnread
            ? "max-h-24 translate-y-0 border-b border-amber-500/30 bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-card/90 text-foreground opacity-100 backdrop-blur-md"
            : "max-h-24 translate-y-0 border-b border-border/80 bg-muted/40 text-muted-foreground opacity-100 backdrop-blur-md"
      }`}
    >
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
          {hasUnread ? (
            <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          )}
          <p className="min-w-0 truncate">
            {hasUnread ? (
              <>
                <span className="font-semibold text-foreground">{unreadSummary}</span>
                {latestUnreadTitle && (
                  <span className="hidden text-muted-foreground sm:inline">
                    {" "}
                    — {latestUnreadTitle}
                  </span>
                )}
              </>
            ) : (
              <span>All caught up — no new notifications.</span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasUnread ? (
            onNotificationsPage && onMarkAllRead ? (
              <button
                type="button"
                disabled={markingRead}
                onClick={() => void handleMarkAllRead()}
                tabIndex={isDismissed ? -1 : 0}
                className="inline-flex h-7 items-center rounded-md bg-amber-500 px-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
              >
                {markingRead ? "Marking..." : "Mark all read"}
              </button>
            ) : (
              <Link
                href="/notifications"
                tabIndex={isDismissed ? -1 : 0}
                className="inline-flex h-7 items-center rounded-md bg-amber-500 px-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
              >
                View alerts
              </Link>
            )
          ) : !onNotificationsPage ? (
            <Link
              href="/notifications"
              tabIndex={isDismissed ? -1 : 0}
              className="inline-flex h-7 items-center rounded-md border border-border bg-background/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              View history
            </Link>
          ) : null}

          <button
            type="button"
            onClick={handleDismiss}
            tabIndex={isDismissed ? -1 : 0}
            aria-label="Dismiss notification banner"
            title="Dismiss"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
