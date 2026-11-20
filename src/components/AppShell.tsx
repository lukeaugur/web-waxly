"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderKanban, LayoutDashboard, Library, Settings, Sparkles } from "lucide-react";
import { PriceTickerBanner } from "./PriceTickerBanner";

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

  return (
    <div className="mx-auto max-w-6xl px-5 py-6 sm:px-6">
      <PriceTickerBanner />

      {/* Compact Holographic Lizard Header */}
      <header className="relative mb-6 overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#09090b] shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/waxly-banner.jpg"
          alt="Waxly holographic lizard trading cards banner"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_45%] opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090b]/90 via-[#09090b]/45 to-[#09090b]/75" />

        <div className="relative flex flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-7">
          <div className="drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-zinc-950/80 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 backdrop-blur-sm">
              <Sparkles className="h-3 w-3" />
              Collector Vault • Local-First
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Waxly</h1>
          </div>

          {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Primary navigation"
          className="relative flex items-center gap-1 border-t border-zinc-800/80 bg-zinc-950/80 px-4 py-2 backdrop-blur-md sm:px-6"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                    : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main>{children}</main>
    </div>
  );
}
