"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  Camera,
  Database,
  FileBarChart2,
  FolderKanban,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Plus,
  Settings,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncStatusIndicator } from "@/components/SyncStatusIndicator";
import { TopNotificationBanner } from "@/components/TopNotificationBanner";
import { WaxlyLogo } from "@/components/WaxlyLogo";
import type { CardRow, CollectionRow } from "@/db/schema";
import { authClient } from "@/lib/authClient";
import {
  clearCachedNotifications,
  fetchNotificationsOnce,
  setCachedNotifications,
  type NotificationSummaryPayload,
} from "@/lib/notificationsClient";
import type { ScannedCardDraft } from "@/lib/scanner";
const AddEditCardModal = dynamic(
  () => import("./AddEditCardModal").then((m) => m.AddEditCardModal),
  { ssr: false }
);
const WebcamScannerModal = dynamic(
  () => import("./WebcamScannerModal").then((m) => m.WebcamScannerModal),
  { ssr: false }
);

interface AppShellProps {
  children: React.ReactNode;
  actions?: React.ReactNode;
  title?: string;
  subtitle?: string;
  collections?: CollectionRow[];
  existingCards?: CardRow[];
  enableRemoteDuplicateCheck?: boolean;
  editCard?: CardRow | null;
  onEditCardClose?: () => void;
  onCardsChanged?: () => void | Promise<void>;
  needsSetup?: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/collection", label: "Collection", icon: Library },
  { href: "/binders", label: "Binders & Boxes", icon: FolderKanban },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/reports", label: "Reports", icon: FileBarChart2 },
  { href: "/notifications", label: "Alerts", icon: Bell },
  { href: "/data", label: "Import & Backup", icon: Database },
  { href: "/settings", label: "Configuration", icon: Settings },
] as const;

let cachedUnreadNotifications = 0;
let cachedLatestUnreadId: string | null = null;
let cachedLatestUnreadTitle: string | null = null;
let cachedNotificationsLoaded = false;
let cachedNeedsSetup = false;

function applyNotificationPayload(data: NotificationSummaryPayload) {
  const count = typeof data.unreadCount === "number" ? data.unreadCount : 0;
  const latestUnread =
    data.notifications?.find((n) => n.readAt == null && n.dismissedAt == null) ?? null;
  cachedUnreadNotifications = count;
  cachedLatestUnreadId = latestUnread?.id ?? null;
  cachedLatestUnreadTitle = latestUnread?.title ?? null;
  cachedNotificationsLoaded = true;
  return {
    count,
    latestId: cachedLatestUnreadId,
    latestTitle: cachedLatestUnreadTitle,
  };
}

export function AppShell({
  children,
  actions,
  title,
  subtitle,
  collections: propCollections,
  existingCards = [],
  enableRemoteDuplicateCheck = false,
  editCard = null,
  onEditCardClose,
  onCardsChanged,
  needsSetup,
}: AppShellProps) {
  const effectiveNeedsSetup = needsSetup ?? cachedNeedsSetup;
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(cachedUnreadNotifications);
  const [latestUnreadId, setLatestUnreadId] = useState<string | null>(cachedLatestUnreadId);
  const [latestUnreadTitle, setLatestUnreadTitle] = useState<string | null>(cachedLatestUnreadTitle);
  const [notificationsLoaded, setNotificationsLoaded] = useState(cachedNotificationsLoaded);

  useEffect(() => {
    if (typeof needsSetup === "boolean") {
      cachedNeedsSetup = needsSetup;
    }
    if (effectiveNeedsSetup || cachedNotificationsLoaded) return;
    let ignore = false;
    void fetchNotificationsOnce().then((data) => {
      if (ignore || !data || typeof data.unreadCount !== "number") return;
      const summary = applyNotificationPayload(data);
      setUnreadNotifications(summary.count);
      setLatestUnreadId(summary.latestId);
      setLatestUnreadTitle(summary.latestTitle);
      setNotificationsLoaded(true);
    });
    return () => {
      ignore = true;
    };
  }, [pathname, needsSetup, effectiveNeedsSetup]);

  useEffect(() => {
    function handleNotificationsUpdated(event: Event) {
      const detail = (event as CustomEvent<NotificationSummaryPayload>).detail;
      if (!detail || typeof detail.unreadCount !== "number") return;
      setCachedNotifications(detail);
      const summary = applyNotificationPayload(detail);
      setUnreadNotifications(summary.count);
      setLatestUnreadId(summary.latestId);
      setLatestUnreadTitle(summary.latestTitle);
      setNotificationsLoaded(true);
    }
    window.addEventListener("waxly:notifications-updated", handleNotificationsUpdated);
    return () => {
      window.removeEventListener("waxly:notifications-updated", handleNotificationsUpdated);
    };
  }, []);

  async function handleBannerMarkAllRead() {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "read_all" }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as NotificationSummaryPayload;
      const summary = applyNotificationPayload(data);
      setUnreadNotifications(summary.count);
      setLatestUnreadId(summary.latestId);
      setLatestUnreadTitle(summary.latestTitle);
      setNotificationsLoaded(true);
      window.dispatchEvent(new CustomEvent("waxly:notifications-updated", { detail: data }));
    } catch {
      // Non-blocking
    }
  }

  const [fetchedCollections, setFetchedCollections] = useState<CollectionRow[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannedDraft, setScannedDraft] = useState<ScannedCardDraft | null>(null);
  const [fromScanner, setFromScanner] = useState(false);

  const activeCollections = propCollections ?? fetchedCollections;

  const activeNav = NAV_ITEMS.find(({ href }) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
  );
  const pageTitle = title ?? activeNav?.label ?? "Waxly";

  async function ensureCollectionsLoaded() {
    if (propCollections !== undefined || fetchedCollections.length > 0) return;
    try {
      const res = await fetch("/api/collections");
      if (res.ok) {
        const data = (await res.json()) as { collections?: CollectionRow[] };
        if (Array.isArray(data.collections)) setFetchedCollections(data.collections);
      }
    } catch {
      // Non-blocking: modal still works with empty collections
    }
  }

  function openAddModal(draft: ScannedCardDraft | null = null) {
    setMobileOpen(false);
    setScannedDraft(draft);
    setShowAddModal(true);
    void ensureCollectionsLoaded();
  }

  function openScannerModal() {
    setMobileOpen(false);
    setShowScannerModal(true);
    void ensureCollectionsLoaded();
  }

  async function handleSaved() {
    if (onCardsChanged) {
      await onCardsChanged();
    } else {
      router.refresh();
    }
  }

  async function handleSignOut() {
    cachedUnreadNotifications = 0;
    cachedLatestUnreadId = null;
    cachedLatestUnreadTitle = null;
    cachedNotificationsLoaded = false;
    cachedNeedsSetup = false;
    clearCachedNotifications();
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  function renderQuickActions() {
    if (effectiveNeedsSetup) {
      return (
        <div className="border-b border-border px-3 py-3">
          <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            <p className="flex items-center gap-1.5 font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Setup Required
            </p>
            <p className="mt-1 leading-relaxed opacity-90">
              Select your Games &amp; Sports to unlock adding and scanning cards.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-2 gap-2 border-b border-border px-3 py-3">
        <Button
          type="button"
          size="sm"
          onClick={() => openAddModal(null)}
          className="h-9 w-full gap-1.5 font-semibold"
        >
          <Plus className="h-4 w-4" />
          Add Card
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={openScannerModal}
          aria-label="Scan Card"
          title="Scan Card"
          className="h-9 w-full gap-1.5 border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
        >
          <Camera className="h-4 w-4" />
          <span>Scan</span>
        </Button>
      </div>
    );
  }

  function renderNavLinks(onNavigate?: () => void) {
    const items = effectiveNeedsSetup
      ? NAV_ITEMS.filter((item) => item.href === "/" || item.href === "/settings").map((item) =>
          item.href === "/" ? { ...item, label: "Get Started" } : item
        )
      : NAV_ITEMS;

    return (
      <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
        {items.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`inline-flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{label}</span>
              {effectiveNeedsSetup && href === "/settings" && (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                >
                  Setup
                </Badge>
              )}
              {!effectiveNeedsSetup && href === "/notifications" && unreadNotifications > 0 && (
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    );
  }

  function renderSidebarFooter() {
    return (
      <div className="flex items-center justify-between gap-2 border-t border-border p-3">
        {session?.user ? (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5 rounded-md border border-border bg-muted/40 py-1 pl-2.5 pr-1 text-xs">
            <Link
              href="/settings?tab=account"
              title="Manage account & connected sign-in"
              className="truncate font-medium text-foreground transition-colors hover:text-amber-600 dark:hover:text-amber-300"
            >
              {session.user.name || session.user.email}
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              title="Sign out"
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Waxly Vault</span>
        )}
        <ThemeToggle />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen md:gap-2.5 md:p-2.5">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      {/* Desktop Sidebar */}
      <aside className="sticky top-2.5 hidden h-[calc(100vh-1.25rem)] w-60 shrink-0 flex-col rounded-2xl border border-border bg-sidebar/95 backdrop-blur-md md:flex">
        <div className="flex h-14 items-center border-b border-border px-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-foreground transition-opacity hover:opacity-90"
          >
            <WaxlyLogo className="h-6 w-6 shrink-0" />
            <span>Waxly</span>
          </Link>
        </div>
        {renderQuickActions()}
        {renderNavLinks()}
        {renderSidebarFooter()}
      </aside>

      {/* Mobile Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-64 flex-col p-0">
          <SheetHeader className="flex h-14 flex-row items-center border-b border-border px-4">
            <SheetTitle className="flex items-center gap-2 text-lg font-bold">
              <WaxlyLogo className="h-6 w-6 shrink-0" />
              <span>Waxly</span>
            </SheetTitle>
          </SheetHeader>
          {renderQuickActions()}
          {renderNavLinks(() => setMobileOpen(false))}
          {renderSidebarFooter()}
        </SheetContent>
      </Sheet>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col md:overflow-hidden md:rounded-2xl md:border md:border-border md:bg-card/25">
        <div className="sticky top-0 z-20">
          {!effectiveNeedsSetup && notificationsLoaded && pathname !== "/notifications" && (
            <TopNotificationBanner
              unreadCount={unreadNotifications}
              latestUnreadId={latestUnreadId}
              latestUnreadTitle={latestUnreadTitle}
              pathname={pathname}
              onMarkAllRead={handleBannerMarkAllRead}
            />
          )}
          <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border bg-card/75 px-5 py-2.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="h-9 w-9 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-[length:var(--text-page-title)] font-semibold tracking-tight text-foreground">
                {pageTitle}
              </h1>
              {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {!effectiveNeedsSetup && <SyncStatusIndicator onSyncCompleted={onCardsChanged} />}
          </div>
          </header>
        </div>

        <main id="main-content" tabIndex={-1} className="@container/main mx-auto w-full max-w-7xl flex-1 space-y-6 p-5 outline-none sm:p-6">
          {children}
        </main>
      </div>

      {(showAddModal || editCard) && (
        <AddEditCardModal
          card={editCard}
          initialDraft={editCard ? null : scannedDraft}
          fromScanner={!editCard && fromScanner}
          collections={activeCollections}
          existingCards={existingCards}
          enableRemoteDuplicateCheck={enableRemoteDuplicateCheck}
          onClose={() => {
            setShowAddModal(false);
            setScannedDraft(null);
            setFromScanner(false);
            onEditCardClose?.();
          }}
          onSaved={async () => {
            setShowAddModal(false);
            setScannedDraft(null);
            setFromScanner(false);
            onEditCardClose?.();
            await handleSaved();
          }}
          onScanAnother={async () => {
            setShowAddModal(false);
            setScannedDraft(null);
            setFromScanner(false);
            onEditCardClose?.();
            await handleSaved();
            setShowScannerModal(true);
          }}
        />
      )}

      {showScannerModal && (
        <WebcamScannerModal
          collections={activeCollections}
          onClose={() => setShowScannerModal(false)}
          onScanned={(draft) => {
            setShowScannerModal(false);
            setFromScanner(true);
            openAddModal(draft);
          }}
          onBatchCommitted={async () => {
            setShowScannerModal(false);
            await handleSaved();
          }}
        />
      )}
    </div>
  );
}
