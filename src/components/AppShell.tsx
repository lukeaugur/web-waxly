"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FolderKanban, LayoutDashboard, Library, LogOut, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WaxlyLogo } from "@/components/WaxlyLogo";
import { authClient } from "@/lib/authClient";

interface AppShellProps {
  children: React.ReactNode;
  actions?: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/collection", label: "Collection", icon: Library },
  { href: "/binders", label: "Binders & Vaults", icon: FolderKanban },
  { href: "/settings", label: "Configuration", icon: Settings },
] as const;

export function AppShell({ children, actions }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-6xl px-5 pb-8 sm:px-6">
      <header className="mb-6 overflow-hidden rounded-xl border border-border bg-card/85 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-foreground transition-opacity hover:opacity-90 sm:text-2xl"
          >
            <WaxlyLogo className="h-7 w-7 shrink-0" />
            <span>Waxly</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {session?.user && (
              <div className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-muted/40 pl-3 pr-1 text-xs">
                <span className="max-w-[140px] truncate font-medium text-foreground">
                  {session.user.name || session.user.email}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleSignOut()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
            <ThemeToggle />
          </div>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex flex-wrap items-center gap-1 border-t border-border bg-muted/40 px-4 py-2 sm:px-6"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="space-y-6">{children}</main>
    </div>
  );
}
