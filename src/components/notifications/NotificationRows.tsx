"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Bookmark,
  BookmarkCheck,
  Calendar,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import type { NotificationRow } from "@/db/schema";
import { formatRelativeSyncTime } from "@/lib/syncStatus";

export type NotificationAction =
  | "read"
  | "unread"
  | "save"
  | "unsave"
  | "delete"
  | "restore"
  | "purge";

export const TYPE_LABELS: Record<NotificationRow["type"], string> = {
  weekly_digest: "Weekly Report",
  price_pop: "Price Pop",
  price_drop: "Price Drop",
  ath_reached: "New ATH",
  stale_sync: "Stale Sync",
  missing_valuation: "Missing Value",
};

export const GROUP_LABELS: Record<NotificationRow["type"], string> = {
  weekly_digest: "Weekly Reports",
  price_pop: "Price Pops",
  price_drop: "Price Drops",
  ath_reached: "New All-Time Highs",
  stale_sync: "Stale Syncs",
  missing_valuation: "Missing Valuations",
};

export function NotificationIcon({ type }: { type: NotificationRow["type"] }) {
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

interface NotificationAlertRowProps {
  item: NotificationRow;
  indented: boolean;
  isSelected: boolean;
  busy: boolean;
  onToggleSelect: (id: string) => void;
  onRunAction: (action: NotificationAction, ids: string[]) => void;
}

export function NotificationAlertRow({
  item,
  indented,
  isSelected,
  busy,
  onToggleSelect,
  onRunAction,
}: NotificationAlertRowProps) {
  const isUnread = item.readAt === null;
  const isSaved = item.savedAt !== null;
  const isDeleted = item.dismissedAt !== null;

  return (
    <TableRow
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
          onChange={() => onToggleSelect(item.id)}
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
                onClick={() => onRunAction("restore", [item.id])}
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
                onClick={() => onRunAction("purge", [item.id])}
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
                onClick={() => onRunAction(isUnread ? "read" : "unread", [item.id])}
                className="h-7 px-2 text-xs"
              >
                {isUnread ? "Mark read" : "Mark unread"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => onRunAction(isSaved ? "unsave" : "save", [item.id])}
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
                onClick={() => onRunAction("delete", [item.id])}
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
}

interface NotificationGroupRowProps {
  type: NotificationRow["type"];
  rows: NotificationRow[];
  isExpanded: boolean;
  groupAllSelected: boolean;
  groupHasUnread: boolean;
  newestCreatedAt: number;
  isDeletedTab: boolean;
  busy: boolean;
  onToggleExpand: (type: NotificationRow["type"]) => void;
  onToggleSelectGroup: (rows: NotificationRow[]) => void;
  onRunAction: (action: NotificationAction, ids: string[]) => void;
}

export function NotificationGroupRow({
  type,
  rows,
  isExpanded,
  groupAllSelected,
  groupHasUnread,
  newestCreatedAt,
  isDeletedTab,
  busy,
  onToggleExpand,
  onToggleSelectGroup,
  onRunAction,
}: NotificationGroupRowProps) {
  const groupIds = rows.map((r) => r.id);
  const previewNames = rows
    .slice(0, 2)
    .map((r) => r.title)
    .join(" • ");

  return (
    <TableRow className={groupHasUnread ? "bg-amber-500/[0.03]" : undefined}>
      <TableCell className="w-8">
        <input
          type="checkbox"
          checked={groupAllSelected}
          onChange={() => onToggleSelectGroup(rows)}
          aria-label={`Select all ${GROUP_LABELS[type]}`}
          className="h-4 w-4 rounded border-border accent-amber-500"
        />
      </TableCell>
      <TableCell className="w-full max-w-0 whitespace-normal">
        <button
          type="button"
          onClick={() => onToggleExpand(type)}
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
          {isDeletedTab ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onRunAction("restore", groupIds)}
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
                onClick={() => onRunAction(groupHasUnread ? "read" : "unread", groupIds)}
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
                onClick={() => onRunAction("delete", groupIds)}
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
}
