"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCheck,
  Loader2,
  RefreshCw,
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

type FilterTab = "all" | "unread" | "moves" | "weekly" | "hygiene";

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
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [cardFilter, setCardFilter] = useState(initialCardId);
  const [busy, setBusy] = useState(false);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (cardFilter && item.cardId !== cardFilter) return false;
      if (activeTab === "unread") return item.readAt === null;
      if (activeTab === "moves") {
        return (
          item.type === "price_pop" ||
          item.type === "price_drop" ||
          item.type === "ath_reached" ||
          item.type === "want_target_hit"
        );
      }
      if (activeTab === "weekly") return item.type === "weekly_digest";
      if (activeTab === "hygiene") {
        return item.type === "stale_sync" || item.type === "missing_valuation";
      }
      return true;
    });
  }, [items, activeTab, cardFilter]);

  async function handleRefresh() {
    setBusy(true);
    try {
      const res = await fetch("/api/notifications/refresh", { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications?: NotificationRow[];
          unreadCount?: number;
        };
        if (data.notifications) setItems(data.notifications);
        if (typeof data.unreadCount === "number") setUnreadCount(data.unreadCount);
      }
    } finally {
      setBusy(false);
    }
  }

  async function runAction(
    action: "read" | "unread" | "dismiss" | "read_all",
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
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Notifications"
      subtitle={`${unreadCount} unread alert${unreadCount === 1 ? "" : "s"} across your vault`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void handleRefresh()}
            className="h-8 gap-1.5"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Refresh Alerts
          </Button>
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
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as FilterTab)}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="all">All ({items.length})</TabsTrigger>
            <TabsTrigger value="unread">Unread ({unreadCount})</TabsTrigger>
            <TabsTrigger value="moves">Price Moves</TabsTrigger>
            <TabsTrigger value="weekly">Weekly Reports</TabsTrigger>
            <TabsTrigger value="hygiene">Vault Hygiene</TabsTrigger>
          </TabsList>
        </Tabs>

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

      {filteredItems.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No notifications match this filter. Click <strong>Refresh Alerts</strong> or check{" "}
            <Link href="/settings" className="text-amber-500 underline hover:text-amber-400">
              Configuration
            </Link>{" "}
            to adjust thresholds.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const isUnread = item.readAt === null;
            return (
              <Card
                key={item.id}
                className={
                  isUnread
                    ? "border-amber-500/40 bg-amber-500/[0.04]"
                    : "border-border bg-card/80 opacity-85"
                }
              >
                <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                      <NotificationIcon type={item.type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{item.title}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {TYPE_LABELS[item.type]}
                        </Badge>
                        {isUnread && (
                          <Badge className="bg-amber-500/20 text-[10px] text-amber-700 dark:text-amber-300">
                            Unread
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{item.message}</p>
                      <p className="mt-1.5 text-[11px] text-muted-foreground/80">
                        {formatRelativeSyncTime(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.cardId && (
                      <Link
                        href={`/collection?q=${encodeURIComponent(item.title.split(" popped")[0].split(" dropped")[0].split(" hit")[0].split(" is missing")[0].split(" price sync")[0])}`}
                        className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-300"
                      >
                        View Card
                      </Link>
                    )}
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
                      size="icon"
                      disabled={busy}
                      aria-label={`Dismiss ${item.title}`}
                      onClick={() => void runAction("dismiss", [item.id])}
                      className="h-7 w-7 text-muted-foreground hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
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
