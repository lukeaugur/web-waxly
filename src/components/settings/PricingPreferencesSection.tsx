"use client";

import { Loader2, RefreshCw, Save, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PublicSettingsSnapshot } from "@/lib/settings";

interface PricingPreferencesSectionProps {
  settings: PublicSettingsSnapshot;
  platform: "all" | "ebay" | "tcgplayer";
  autoSnapshot: "true" | "false";
  dailySyncEnabled: "true" | "false";
  syncingPrices: boolean;
  savingKey: string | null;
  onPlatformChange: (value: "all" | "ebay" | "tcgplayer") => void;
  onAutoSnapshotChange: (value: "true" | "false") => void;
  onDailySyncChange: (value: "true" | "false") => void;
  onSyncNow: () => void;
  onSavePreferences: () => void;
}

/** Marketplace, snapshot, and daily sync preference controls. */
export function PricingPreferencesSection({
  settings,
  platform,
  autoSnapshot,
  dailySyncEnabled,
  syncingPrices,
  savingKey,
  onPlatformChange,
  onAutoSnapshotChange,
  onDailySyncChange,
  onSyncNow,
  onSavePreferences,
}: PricingPreferencesSectionProps) {
  return (
    <Card className="p-0">
      <CardHeader className="flex flex-row items-center gap-3 border-b border-border px-6 py-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-input bg-background text-foreground/90">
          <SlidersHorizontal className="h-4 w-4" />
        </div>
        <div>
          <CardTitle className="text-base">Pricing &amp; Lookup Preferences</CardTitle>
          <CardDescription className="text-xs">
            Customize how Waxly queries sold comps and records market value updates.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="px-6 py-5">

      <div className="grid gap-5 md:grid-cols-3">
        <div>
          <label
            htmlFor="thecardapi-platform"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Preferred Marketplace Filter (The Card API)
          </label>
          <select
            id="thecardapi-platform"
            value={platform}
            onChange={(e) => onPlatformChange(e.target.value as "all" | "ebay" | "tcgplayer")}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            <option value="all">All Marketplaces (eBay, TCGplayer, Auctions)</option>
            <option value="ebay">eBay Only</option>
            <option value="tcgplayer">TCGplayer Only</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="auto-price-snapshot"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Record Price Snapshot on Update
          </label>
          <select
            id="auto-price-snapshot"
            value={autoSnapshot}
            onChange={(e) => onAutoSnapshotChange(e.target.value as "true" | "false")}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            <option value="true">Enabled (Recommended)</option>
            <option value="false">Disabled</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="daily-price-sync"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Daily Price Database Sync
          </label>
          <select
            id="daily-price-sync"
            value={dailySyncEnabled}
            onChange={(e) => onDailySyncChange(e.target.value as "true" | "false")}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            <option value="true">Enabled (Runs every 24h)</option>
            <option value="false">Disabled (Manual only)</option>
          </select>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="text-xs text-muted-foreground">
          {settings.last_price_sync_at ? (
            <>
              Last sync:{" "}
              <span className="text-foreground">
                {new Date(settings.last_price_sync_at).toLocaleString()}
              </span>
              {settings.last_price_sync_summary && (
                <span className="ml-1.5 text-emerald-700 dark:text-emerald-300">
                  ({settings.last_price_sync_summary})
                </span>
              )}
            </>
          ) : (
            "No daily sync has run yet."
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={syncingPrices}
            onClick={onSyncNow}
            className="border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            {syncingPrices ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {syncingPrices ? "Syncing..." : "Sync All Cards Now"}
          </Button>

          <Button
            type="button"
            size="lg"
            disabled={savingKey !== null}
            onClick={onSavePreferences}
          >
            <Save className="h-4 w-4" />
            Save Preferences
          </Button>
        </div>
      </div>
      </CardContent>
    </Card>
  );
}
