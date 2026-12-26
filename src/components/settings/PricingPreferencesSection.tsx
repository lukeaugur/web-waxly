"use client";

import { useState } from "react";
import { Globe, Loader2, Save, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { PublicSettingsSnapshot } from "@/lib/settings";

interface PricingPreferencesSectionProps {
  settings: PublicSettingsSnapshot;
  searxngUrl: string;
  autoSnapshot: "true" | "false";
  dailySyncEnabled: "true" | "false";
  imageConfidenceThreshold: string;
  pricingMinConfidence: "low" | "medium" | "high";
  savingKey: string | null;
  onSearxngUrlChange: (value: string) => void;
  onAutoSnapshotChange: (value: "true" | "false") => void;
  onDailySyncChange: (value: "true" | "false") => void;
  onImageConfidenceChange: (value: string) => void;
  onPricingMinConfidenceChange: (value: "low" | "medium" | "high") => void;
  onSavePreferences: () => void;
}

/** SearXNG web-search, snapshot, confidence threshold, and daily sync preference controls. */
export function PricingPreferencesSection({
  settings,
  searxngUrl,
  autoSnapshot,
  dailySyncEnabled,
  imageConfidenceThreshold,
  pricingMinConfidence,
  savingKey,
  onSearxngUrlChange,
  onAutoSnapshotChange,
  onDailySyncChange,
  onImageConfidenceChange,
  onPricingMinConfidenceChange,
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

      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <label
            htmlFor="searxng-url"
            className="mb-1.5 block truncate text-xs font-medium text-foreground/90"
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
              className="h-9 text-sm"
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

        <div className="min-w-0">
          <label
            htmlFor="auto-price-snapshot"
            className="mb-1.5 block truncate text-xs font-medium text-foreground/90"
          >
            Price Snapshot on Update
          </label>
          <Select
            id="auto-price-snapshot"
            value={autoSnapshot}
            onChange={(e) => onAutoSnapshotChange(e.target.value as "true" | "false")}
          >
            <option value="true">Enabled (Recommended)</option>
            <option value="false">Disabled</option>
          </Select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor="daily-price-sync"
            className="mb-1.5 block truncate text-xs font-medium text-foreground/90"
          >
            Daily Price Sync
          </label>
          <Select
            id="daily-price-sync"
            value={dailySyncEnabled}
            onChange={(e) => onDailySyncChange(e.target.value as "true" | "false")}
          >
            <option value="true">Enabled (Every 24h)</option>
            <option value="false">Disabled (Manual only)</option>
          </Select>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-5 border-t border-border/60 pt-5 md:grid-cols-2">
        <div className="min-w-0">
          <label
            htmlFor="pricing-min-confidence"
            className="mb-1.5 block truncate text-xs font-medium text-foreground/90"
          >
            Pricing Min Confidence
          </label>
          <Select
            id="pricing-min-confidence"
            value={pricingMinConfidence}
            onChange={(e) =>
              onPricingMinConfidenceChange(e.target.value as "low" | "medium" | "high")
            }
          >
            <option value="low">Low (Accept any 1+ sold comp)</option>
            <option value="medium">Medium (Recommended — require 2+ comps)</option>
            <option value="high">High (Strict — require high confidence / 5+ comps)</option>
          </Select>
          <p className="mt-1 text-xs text-muted-foreground">
            Lower-confidence sync probes preserve the card&apos;s existing market value baseline.
          </p>
        </div>

        <div className="min-w-0">
          <label
            htmlFor="image-confidence-threshold"
            className="mb-1.5 block truncate text-xs font-medium text-foreground/90"
          >
            Image Auto-Fill Confidence (%)
          </label>
          <Input
            id="image-confidence-threshold"
            type="number"
            min={50}
            max={100}
            step={1}
            value={imageConfidenceThreshold}
            onChange={(e) => onImageConfidenceChange(e.target.value)}
            className="h-9 text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Minimum match score (50–100%, default 80%) for automatic artwork backfill.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="text-xs text-muted-foreground">
          {settings.last_price_sync_at ? (
            <>
              Last sync:{" "}
              <span className="text-foreground" suppressHydrationWarning>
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
          <span className="text-xs text-muted-foreground">
            Run manual sync anytime from the <strong>Sync Log</strong> button in the header.
          </span>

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
