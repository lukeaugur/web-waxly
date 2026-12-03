"use client";

import { Loader2, RefreshCw, Save, SlidersHorizontal } from "lucide-react";
import type { PublicSettingsSnapshot } from "@/lib/settings";

interface PricingPreferencesSectionProps {
  settings: PublicSettingsSnapshot;
  platform: "all" | "ebay" | "tcgplayer";
  autoSnapshot: "true" | "false";
  dailySyncEnabled: "true" | "false";
  feePercent: string;
  shippingCents: string;
  syncingPrices: boolean;
  savingKey: string | null;
  onPlatformChange: (value: "all" | "ebay" | "tcgplayer") => void;
  onAutoSnapshotChange: (value: "true" | "false") => void;
  onDailySyncChange: (value: "true" | "false") => void;
  onFeePercentChange: (value: string) => void;
  onShippingCentsChange: (value: string) => void;
  notifyWeeklyDigest: "true" | "false";
  notifyPopPercent: string;
  notifyDropPercent: string;
  notifyStaleDays: string;
  onNotifyWeeklyDigestChange: (value: "true" | "false") => void;
  onNotifyPopPercentChange: (value: string) => void;
  onNotifyDropPercentChange: (value: string) => void;
  onNotifyStaleDaysChange: (value: string) => void;
  onSyncNow: () => void;
  onSavePreferences: () => void;
}

/** Marketplace, snapshot, daily sync, and liquidation fee preference controls. */
export function PricingPreferencesSection({
  settings,
  platform,
  autoSnapshot,
  dailySyncEnabled,
  feePercent,
  shippingCents,
  syncingPrices,
  savingKey,
  onPlatformChange,
  onAutoSnapshotChange,
  onDailySyncChange,
  onFeePercentChange,
  onShippingCentsChange,
  notifyWeeklyDigest,
  notifyPopPercent,
  notifyDropPercent,
  notifyStaleDays,
  onNotifyWeeklyDigestChange,
  onNotifyPopPercentChange,
  onNotifyDropPercentChange,
  onNotifyStaleDaysChange,
  onSyncNow,
  onSavePreferences,
}: PricingPreferencesSectionProps) {
  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-xl">
      <div className="mb-5 flex items-center gap-2.5 border-b border-border pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-input bg-background text-foreground/90">
          <SlidersHorizontal className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">Pricing &amp; Lookup Preferences</h3>
          <p className="text-xs text-muted-foreground">
            Customize how Waxly queries sold comps and records market value updates.
          </p>
        </div>
      </div>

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
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-amber-400/60 focus:outline-none"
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
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-amber-400/60 focus:outline-none"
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
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-amber-400/60 focus:outline-none"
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

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Net Liquidation Fee (%)
            </label>
            <input
              value={feePercent}
              onChange={(e) => onFeePercentChange(e.target.value)}
              aria-label="Net Liquidation Fee Percent"
              placeholder="13.25"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Marketplace fee % (e.g., eBay ~13.25%, TCGplayer ~12.75%).
            </p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Shipping &amp; Supplies per Sale (cents)
            </label>
            <input
              value={shippingCents}
              onChange={(e) => onShippingCentsChange(e.target.value)}
              aria-label="Shipping Cost Cents"
              placeholder="150"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Default 150 cents ($1.50) per card/lot sold.
            </p>
          </div>
        </div>

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Weekly Vault Report
            </label>
            <select
              aria-label="Weekly Vault Report"
              value={notifyWeeklyDigest}
              onChange={(e) => onNotifyWeeklyDigestChange(e.target.value as "true" | "false")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Price Pop Alert (%)
            </label>
            <input
              value={notifyPopPercent}
              onChange={(e) => onNotifyPopPercentChange(e.target.value)}
              aria-label="Price Pop Alert Percent"
              placeholder="25"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Steady Drop Alert (%)
            </label>
            <input
              value={notifyDropPercent}
              onChange={(e) => onNotifyDropPercentChange(e.target.value)}
              aria-label="Steady Drop Alert Percent"
              placeholder="15"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Stale Sync Alert (Days)
            </label>
            <input
              value={notifyStaleDays}
              onChange={(e) => onNotifyStaleDaysChange(e.target.value)}
              aria-label="Stale Sync Alert Days"
              placeholder="30"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={syncingPrices}
            onClick={onSyncNow}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
          >
            {syncingPrices ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {syncingPrices ? "Syncing..." : "Sync All Cards Now"}
          </button>

          <button
            type="button"
            disabled={savingKey !== null}
            onClick={onSavePreferences}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-700 dark:text-amber-300 transition hover:bg-amber-400/25 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Save Preferences
          </button>
        </div>
      </div>
    </section>
  );
}
