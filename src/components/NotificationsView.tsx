"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Bookmark,
  BookmarkCheck,
  Calendar,
  CheckCheck,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { NotificationRow } from "@/db/schema";
import { formatRelativeSyncTime } from "@/lib/syncStatus";
import { AppShell } from "./AppShell";

interface NotificationsViewProps {
  initialNotifications: NotificationRow[];
  initialUnreadCount: number;
  initialCardId?: string;
}

type LifecycleTab = "unread" | "read" | "saved" | "deleted";
type CategoryFilter = "all" | "prices" | "reports" | "hygiene";

const TYPE_LABELS: Record<NotificationRow["type"], string> = {
  weekly_digest: "Weekly Report",
  price_pop: "Price Pop",
  price_drop: "Price Drop",
  ath_reached: "New ATH",
  stale_sync: "Stale Sync",
  missing_valuation: "Missing Value",
  want_target_hit: "Want Target",
};

function NotificationIcon({ type }: { type: NotificationRow["type"] }) {
  switch (type) {
    case "price_pop":
      return <TrendingUp className="h-4 w-4 text-emerald-500" />;
    case "price_drop":
      return <TrendingDown className="h-4 w-4 text-rose-500" />;
    case "ath_reached":
      return <Trophy className="h-4 w-4 text-amber-500" />;
    case "weekly_digest":
      return <Calendar className="h-4 w-4 text-amber-500" />;
    case "stale_sync":
    case "missing_valuation":
      return <AlertTriangle className="h-4 w-4 text-amber-500" />;
    default:
      return <Bell className="h-4 w-4 text-muted-foreground" />;
  }
}

export function NotificationsView({
  initialNotifications,
  initialUnreadCount,
  initialCardId = "",
}: NotificationsViewProps) {
  const [items, setItems] = useState<NotificationRow[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [activeTab, setActiveTab] = useState<LifecycleTab>(
    initialUnreadCount > 0 || initialCardId ? "unread" : "read"
  );
  const [cardFilter, setCardFilter] = useState(initialCardId);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function handleSync(event: Event) {
      const detail = (
        event as CustomEvent<{ notifications?: NotificationRow[]; unreadCount?: number }>
      ).detail;
      if (!detail) return;
      if (detail.notifications) setItems(detail.notifications);
      if (typeof detail.unreadCount === "number") setUnreadCount(detail.unreadCount);
    }
    window.addEventListener("waxly:notifications-updated", handleSync);
    return () => {
      window.removeEventListener("waxly:notifications-updated", handleSync);
    };
  }, []);

  useEffect(() => {
    const latestUnread = initialNotifications.find(
      (n) => n.dismissedAt === null && n.readAt === null
    );
    window.dispatchEvent(
      new CustomEvent("waxly:notifications-updated", {
        detail: {
          unreadCount: initialUnreadCount,
          latestUnreadId: latestUnread?.id ?? null,
          latestUnreadTitle: latestUnread?.title ?? null,
        },
      })
    );
  }, [initialNotifications, initialUnreadCount]);

  const counts = useMemo(() => {
    const active = items.filter((i) => i.dismissedAt === null);
    return {
      unread: active.filter((i) => i.readAt === null).length,
      read: active.filter((i) => i.readAt !== null).length,
      saved: active.filter((i) => i.savedAt !== null).length,
      deleted: items.filter((i) => i.dismissedAt !== null).length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (cardFilter && item.cardId !== cardFilter) return false;
      if (categoryFilter === "prices") {
        if (
          item.type !== "price_pop" &&
          item.type !== "price_drop" &&
          item.type !== "ath_reached" &&
          item.type !== "want_target_hit"
        ) {
          return false;
        }
      } else if (categoryFilter === "reports") {
        if (item.type !== "weekly_digest") return false;
      } else if (categoryFilter === "hygiene") {
        if (item.type !== "stale_sync" && item.type !== "missing_valuation") return false;
      }
      if (activeTab === "deleted") return item.dismissedAt !== null;
      if (item.dismissedAt !== null) return false;
      if (activeTab === "unread") return item.readAt === null;
      if (activeTab === "read") return item.readAt !== null;
      if (activeTab === "saved") return item.savedAt !== null;
      return true;
    });
  }, [items, activeTab, cardFilter, categoryFilter]);

  const visibleSelectedIds = useMemo(() => {
    return filteredItems.filter((i) => selectedIds.has(i.id)).map((i) => i.id);
  }, [filteredItems, selectedIds]);

  const allVisibleSelected =
    filteredItems.length > 0 && visibleSelectedIds.length === filteredItems.length;

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i.id)));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runAction(
    action:
      | "read"
      | "unread"
      | "save"
      | "unsave"
      | "delete"
      | "restore"
      | "purge"
      | "purge_deleted"
      | "read_all",
    notificationIds?: string[]
  ) {
    setBusy(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, notificationIds }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications?: NotificationRow[];
          unreadCount?: number;
        };
        if (data.notifications) setItems(data.notifications);
        if (typeof data.unreadCount === "number") setUnreadCount(data.unreadCount);
        setSelectedIds(new Set());
        window.dispatchEvent(new CustomEvent("waxly:notifications-updated", { detail: data }));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Notifications"
      needsSetup={false}
      subtitle={`${unreadCount} unread alert${unreadCount === 1 ? "" : "s"} across your vault`}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground/85 transition hover:border-amber-400/50 hover:text-foreground"
          >
            Alert Settings
          </Link>
          {unreadCount > 0 && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void runAction("read_all")}
              className="h-8 gap-1.5"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as LifecycleTab);
            setSelectedIds(new Set());
          }}
        >
          <TabsList className="flex-wrap">
            <TabsTrigger value="unread">Unread ({counts.unread})</TabsTrigger>
            <TabsTrigger value="read">Read ({counts.read})</TabsTrigger>
            <TabsTrigger value="saved">Saved ({counts.saved})</TabsTrigger>
            <TabsTrigger value="deleted">Deleted ({counts.deleted})</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1">
            {(
              [
                { id: "all", label: "All Types" },
                { id: "prices", label: "Price Moves" },
                { id: "reports", label: "Weekly Report" },
                { id: "hygiene", label: "Vault Hygiene" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(opt.id);
                  setSelectedIds(new Set());
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  categoryFilter === opt.id
                    ? "bg-amber-400/15 text-amber-700 dark:text-amber-300"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {activeTab === "deleted" && counts.deleted > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void runAction("purge_deleted")}
              className="h-8 gap-1.5 border-rose-500/40 text-xs text-rose-500 hover:bg-rose-500/10 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Purge All Deleted
            </Button>
          )}
          {cardFilter && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCardFilter("")}
              className="h-8 gap-1.5 text-xs"
            >
              Filtered to selected card
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {activeTab === "deleted" && (
        <p className="text-xs text-muted-foreground">
          Deleted notifications are automatically removed after 30 days.
        </p>
      )}

      {filteredItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card/60 px-3.5 py-2">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAll}
              aria-label="Select all notifications"
              className="h-4 w-4 rounded border-border accent-amber-500"
            />
            <span>
              {visibleSelectedIds.length > 0
                ? `${visibleSelectedIds.length} of ${filteredItems.length} selected`
                : `Select all (${filteredItems.length})`}
            </span>
          </label>

          {visibleSelectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeTab === "deleted" ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void runAction("restore", visibleSelectedIds)}
                    className="h-7 gap-1 px-2.5 text-xs"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore ({visibleSelectedIds.length})
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void runAction("purge", visibleSelectedIds)}
                    className="h-7 px-2.5 text-xs text-rose-500 hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    Delete Forever ({visibleSelectedIds.length})
                  </Button>
                </>
              ) : (
                <>
                  {activeTab !== "read" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void runAction("read", visibleSelectedIds)}
                      className="h-7 px-2.5 text-xs"
                    >
                      Mark Read
                    </Button>
                  )}
                  {activeTab === "read" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void runAction("unread", visibleSelectedIds)}
                      className="h-7 px-2.5 text-xs"
                    >
                      Mark Unread
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void runAction(activeTab === "saved" ? "unsave" : "save", visibleSelectedIds)
                    }
                    className="h-7 gap-1 px-2.5 text-xs"
                  >
                    <Bookmark className="h-3 w-3" />
                    {activeTab === "saved" ? "Unsave" : "Save"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void runAction("delete", visibleSelectedIds)}
                    className="h-7 gap-1 px-2.5 text-xs text-rose-500 hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </Button>
                </>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds(new Set())}
                className="h-7 px-2 text-xs text-muted-foreground"
              >
                Clear
              </Button>
            </div>
          )}
        </div>
      )}

      {filteredItems.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No {activeTab} notifications. Configure your alert thresholds in{" "}
            <Link href="/settings" className="text-amber-500 underline hover:text-amber-400">
              Configuration → Alerts &amp; Notifications
            </Link>
            .
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const isUnread = item.readAt === null;
            const isSaved = item.savedAt !== null;
            const isDeleted = item.dismissedAt !== null;
            const isSelected = selectedIds.has(item.id);

            return (
              <Card
                key={item.id}
                className={`${
                  isUnread && !isDeleted
                    ? "border-amber-500/40 bg-amber-500/[0.04]"
                    : "border-border bg-card/80 opacity-90"
                } ${isSelected ? "ring-1 ring-amber-500/70" : ""}`}
              >
                <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectOne(item.id)}
                      aria-label={`Select ${item.title}`}
                      className="mt-2.5 h-4 w-4 shrink-0 rounded border-border accent-amber-500"
                    />
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                      <NotificationIcon type={item.type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{item.title}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {TYPE_LABELS[item.type]}
                        </Badge>
                        {isSaved && !isDeleted && (
                          <Badge className="bg-amber-500/15 text-[10px] text-amber-700 dark:text-amber-300">
                            Saved
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{item.message}</p>
                      <p className="mt-1.5 text-[11px] text-muted-foreground/80">
                        {formatRelativeSyncTime(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {item.cardId && !isDeleted && (
                      <Link
                        href={`/collection?cardId=${encodeURIComponent(item.cardId)}`}
                        className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-300"
                      >
                        View Card
                      </Link>
                    )}

                    {isDeleted ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void runAction("restore", [item.id])}
                          className="h-7 gap-1 px-2 text-xs"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void runAction("purge", [item.id])}
                          className="h-7 px-2 text-xs text-rose-500 hover:bg-rose-500/10 hover:text-rose-400"
                        >
                          Delete Forever
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void runAction(isUnread ? "read" : "unread", [item.id])}
                          className="h-7 px-2 text-xs"
                        >
                          {isUnread ? "Mark read" : "Mark unread"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void runAction(isSaved ? "unsave" : "save", [item.id])}
                          className="h-7 gap-1 px-2 text-xs"
                        >
                          {isSaved ? (
                            <>
                              <BookmarkCheck className="h-3.5 w-3.5 text-amber-500" />
                              Unsave
                            </>
                          ) : (
                            <>
                              <Bookmark className="h-3.5 w-3.5" />
                              Save
                            </>
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={busy}
                          aria-label={`Delete ${item.title}`}
                          title="Delete notification"
                          onClick={() => void runAction("delete", [item.id])}
                          className="h-7 w-7 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
