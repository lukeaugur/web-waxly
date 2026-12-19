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
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
};

const GROUP_LABELS: Record<NotificationRow["type"], string> = {
  weekly_digest: "Weekly Reports",
  price_pop: "Price Pops",
  price_drop: "Price Drops",
  ath_reached: "New All-Time Highs",
  stale_sync: "Stale Syncs",
  missing_valuation: "Missing Valuations",
};

const GROUP_ORDER: NotificationRow["type"][] = [
  "weekly_digest",
  "price_pop",
  "ath_reached",
  "price_drop",
  "missing_valuation",
  "stale_sync",
];

function NotificationIcon({ type }: { type: NotificationRow["type"] }) {
  switch (type) {
    case "price_pop":
      return <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
    case "price_drop":
      return <TrendingDown className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />;
    case "ath_reached":
      return <Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    case "weekly_digest":
      return <Calendar className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    case "stale_sync":
    case "missing_valuation":
      return <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    default:
      return <Bell className="h-3.5 w-3.5 text-muted-foreground" />;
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
  const [expandedGroups, setExpandedGroups] = useState<Set<NotificationRow["type"]>>(
    () => new Set()
  );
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
          item.type !== "ath_reached"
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

  const groupedItems = useMemo(() => {
    const byType = new Map<NotificationRow["type"], NotificationRow[]>();
    for (const item of filteredItems) {
      const list = byType.get(item.type) ?? [];
      list.push(item);
      byType.set(item.type, list);
    }
    return GROUP_ORDER.filter((type) => byType.has(type)).map((type) => ({
      type,
      rows: byType.get(type) ?? [],
    }));
  }, [filteredItems]);

  function toggleGroupExpanded(type: NotificationRow["type"]) {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }

  function toggleSelectGroup(rows: NotificationRow[]) {
    const groupIds = rows.map((r) => r.id);
    const allSelected = groupIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of groupIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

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
      title="Alerts"
      needsSetup={false}
      subtitle={`${unreadCount} unread alert${unreadCount === 1 ? "" : "s"} across your vault`}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/settings?tab=alerts"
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
      <Card className="overflow-hidden gap-0 py-0">
        {/* Primary Toolbar (matches Collection & Transactions) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-3">
          <div role="tablist" aria-label="Alert status filter" className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "unread", label: `Unread (${counts.unread})` },
                { id: "read", label: `Read (${counts.read})` },
                { id: "saved", label: `Saved (${counts.saved})` },
                { id: "deleted", label: `Deleted (${counts.deleted})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedIds(new Set());
                }}
                className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                  activeTab === tab.id
                    ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 hover:bg-amber-500/20 dark:text-amber-300"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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
                aria-pressed={categoryFilter === opt.id}
                onClick={() => {
                  setCategoryFilter(opt.id);
                  setSelectedIds(new Set());
                }}
                className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                  categoryFilter === opt.id
                    ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}

            {activeTab === "deleted" && counts.deleted > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void runAction("purge_deleted")}
                className="ms-1 h-7 gap-1 border-rose-500/40 px-2.5 text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
              >
                <Trash2 className="h-3 w-3" />
                Purge All Deleted
              </Button>
            )}

            {cardFilter && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCardFilter("")}
                className="ms-1 h-7 gap-1 px-2.5 text-xs"
              >
                Filtered to selected card
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>

        {/* Bulk selection bar (only shown when items are selected) */}
        {visibleSelectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-amber-500/10 px-5 py-2">
            <span className="text-xs font-medium text-amber-800 dark:text-amber-200">
              {visibleSelectedIds.length} of {filteredItems.length} selected
            </span>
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
                    className="h-7 px-2.5 text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    Delete Forever ({visibleSelectedIds.length})
                  </Button>
                </>
              ) : (
                <>
                  {activeTab !== "read" ? (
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
                  ) : (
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
                    className="h-7 gap-1 px-2.5 text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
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
          </div>
        )}

        {activeTab === "deleted" && (
          <p className="border-b border-border/60 bg-muted/20 px-5 py-2 text-xs text-muted-foreground">
            Deleted alerts are automatically removed after 30 days.
          </p>
        )}

        {filteredItems.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-muted-foreground">
            No {activeTab} alerts. Configure your alert thresholds in{" "}
            <Link
              href="/settings?tab=alerts"
              className="text-amber-600 underline hover:text-amber-500 dark:text-amber-400"
            >
              Configuration → Alerts
            </Link>
            .
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all alerts"
                    className="h-4 w-4 rounded border-border accent-amber-500"
                  />
                </TableHead>
                <TableHead>Alert</TableHead>
                <TableHead className="hidden lg:table-cell">Type</TableHead>
                <TableHead className="hidden text-end sm:table-cell">When</TableHead>
                <TableHead className="text-end">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupedItems.flatMap(({ type, rows }) => {
                const isGroup = rows.length > 1 && !cardFilter;
                const isExpanded = expandedGroups.has(type);
                const groupIds = rows.map((r) => r.id);
                const groupAllSelected = groupIds.every((id) => selectedIds.has(id));
                const groupHasUnread = rows.some((r) => r.readAt === null && r.dismissedAt === null);
                const newestCreatedAt = Math.max(...rows.map((r) => r.createdAt));

                const renderAlertRow = (item: NotificationRow, indented: boolean) => {
                  const isUnread = item.readAt === null;
                  const isSaved = item.savedAt !== null;
                  const isDeleted = item.dismissedAt !== null;
                  const isSelected = selectedIds.has(item.id);

                  return (
                    <TableRow
                      key={item.id}
                      data-state={isSelected ? "selected" : undefined}
                      className={
                        isUnread && !isDeleted
                          ? indented
                            ? "bg-muted/20"
                            : "bg-amber-500/[0.03]"
                          : indented
                            ? "bg-muted/10"
                            : undefined
                      }
                    >
                      <TableCell className="w-8">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Select ${item.title}`}
                          className="h-4 w-4 rounded border-border accent-amber-500"
                        />
                      </TableCell>
                      <TableCell className="w-full max-w-0 whitespace-normal">
                        <div className={`flex items-start gap-2.5 ${indented ? "ps-6" : ""}`}>
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                            <NotificationIcon type={item.type} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-sm ${
                                  isUnread && !isDeleted
                                    ? "font-semibold text-foreground"
                                    : "font-medium text-foreground/90"
                                }`}
                              >
                                {item.title}
                              </span>
                              {isSaved && !isDeleted && (
                                <Badge className="bg-amber-500/15 text-[10px] text-amber-700 dark:text-amber-300">
                                  Saved
                                </Badge>
                              )}
                            </div>
                            <p className="truncate text-xs leading-tight text-muted-foreground">
                              {item.message}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <Badge variant="outline" className="text-[11px]">
                          {TYPE_LABELS[item.type]}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="hidden text-end text-xs tabular-nums text-muted-foreground sm:table-cell"
                        suppressHydrationWarning
                      >
                        {formatRelativeSyncTime(item.createdAt)}
                      </TableCell>
                      <TableCell className="text-end">
                        <div className="inline-flex items-center gap-1">
                          {item.cardId && !isDeleted && (
                            <Link
                              href={`/collection?cardId=${encodeURIComponent(item.cardId)}`}
                              className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-300"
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
                                className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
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
                                onClick={() =>
                                  void runAction(isUnread ? "read" : "unread", [item.id])
                                }
                                className="h-7 px-2 text-xs"
                              >
                                {isUnread ? "Mark read" : "Mark unread"}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(isSaved ? "unsave" : "save", [item.id])
                                }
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
                      </TableCell>
                    </TableRow>
                  );
                };

                if (!isGroup) {
                  return rows.map((item) => renderAlertRow(item, false));
                }

                const previewNames = rows
                  .slice(0, 2)
                  .map((r) => r.title)
                  .join(" • ");

                const groupHeader = (
                  <TableRow
                    key={`group:${type}`}
                    className={groupHasUnread ? "bg-amber-500/[0.03]" : undefined}
                  >
                    <TableCell className="w-8">
                      <input
                        type="checkbox"
                        checked={groupAllSelected}
                        onChange={() => toggleSelectGroup(rows)}
                        aria-label={`Select all ${GROUP_LABELS[type]}`}
                        className="h-4 w-4 rounded border-border accent-amber-500"
                      />
                    </TableCell>
                    <TableCell className="w-full max-w-0 whitespace-normal">
                      <button
                        type="button"
                        onClick={() => toggleGroupExpanded(type)}
                        aria-expanded={isExpanded}
                        className="flex w-full items-center gap-2.5 text-start"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </span>
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                          <NotificationIcon type={type} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-sm ${
                                groupHasUnread
                                  ? "font-semibold text-foreground"
                                  : "font-medium text-foreground/90"
                              }`}
                            >
                              {GROUP_LABELS[type]}
                            </span>
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] tabular-nums">
                              {rows.length}
                            </Badge>
                          </div>
                          <p className="truncate text-xs leading-tight text-muted-foreground">
                            {isExpanded ? "Click to collapse" : previewNames}
                          </p>
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <Badge variant="outline" className="text-[11px]">
                        {TYPE_LABELS[type]}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className="hidden text-end text-xs tabular-nums text-muted-foreground sm:table-cell"
                      suppressHydrationWarning
                    >
                      {formatRelativeSyncTime(newestCreatedAt)}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="inline-flex items-center gap-1">
                        {activeTab === "deleted" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => void runAction("restore", groupIds)}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restore all
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void runAction(groupHasUnread ? "read" : "unread", groupIds)
                              }
                              className="h-7 px-2 text-xs"
                            >
                              {groupHasUnread ? "Mark read" : "Mark unread"}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={busy}
                              aria-label={`Delete all ${GROUP_LABELS[type]}`}
                              title={`Delete all ${GROUP_LABELS[type]}`}
                              onClick={() => void runAction("delete", groupIds)}
                              className="h-7 w-7 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );

                return isExpanded
                  ? [groupHeader, ...rows.map((item) => renderAlertRow(item, true))]
                  : [groupHeader];
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </AppShell>
  );
}
