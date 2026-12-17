"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Globe, Loader2, Save, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { PublicSettingsSnapshot } from "@/lib/settings";

interface PricingPreferencesSectionProps {
  settings: PublicSettingsSnapshot;
  searxngUrl: string;
  autoSnapshot: "true" | "false";
  dailySyncEnabled: "true" | "false";
  savingKey: string | null;
  onSearxngUrlChange: (value: string) => void;
  onAutoSnapshotChange: (value: "true" | "false") => void;
  onDailySyncChange: (value: "true" | "false") => void;
  onSavePreferences: () => void;
}

/** SearXNG web-search, snapshot, and daily sync preference controls. */
export function PricingPreferencesSection({
  settings,
  searxngUrl,
  autoSnapshot,
  dailySyncEnabled,
  savingKey,
  onSearxngUrlChange,
  onAutoSnapshotChange,
  onDailySyncChange,
  onSavePreferences,
}: PricingPreferencesSectionProps) {
  const [testingSearxng, setTestingSearxng] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function handleTestSearxng() {
    setTestingSearxng(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "searxng", url: searxngUrl }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setTestResult({ ok: false, message: data.error || "Connection test failed." });
      } else {
        setTestResult({ ok: true, message: data.message || "Connected to SearXNG." });
      }
    } catch {
      setTestResult({ ok: false, message: "Failed to reach /api/settings/test." });
    } finally {
      setTestingSearxng(false);
    }
  }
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

      <div className="grid items-end gap-5 md:grid-cols-3">
        <div className="min-w-0">
          <label
            htmlFor="searxng-url"
            className="mb-1.5 block text-xs font-medium text-foreground/90"
          >
            Self-Hosted SearXNG URL (Optional)
          </label>
          <div className="flex gap-2">
            <Input
              id="searxng-url"
              type="url"
              value={searxngUrl}
              onChange={(e) => onSearxngUrlChange(e.target.value)}
              placeholder="http://localhost:8080"
              className="h-9 text-base sm:text-sm"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={testingSearxng}
              onClick={() => void handleTestSearxng()}
              className="h-9 shrink-0 gap-1.5"
            >
              {testingSearxng ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Globe className="h-3.5 w-3.5" />
              )}
              Test
            </Button>
          </div>
          {testResult && (
            <p
              className={`mt-1 text-xs ${
                testResult.ok
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {testResult.message}
            </p>
          )}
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
          <Link
            href="/data"
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200"
          >
            Run manual sync in Data &amp; Sync <ArrowRight className="h-3.5 w-3.5" />
          </Link>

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
