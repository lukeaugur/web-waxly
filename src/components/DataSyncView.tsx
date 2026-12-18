"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Download,
  FileSpreadsheet,
  HardDrive,
  ImagePlus,
  Layers,
  Loader2,
  RefreshCw,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CardRow } from "@/db/schema";
import { cardsToCsv, type CsvExportColumn } from "@/lib/csv";
import { runBackgroundJob } from "@/lib/pollJob";
import { AppShell } from "./AppShell";
import { BackupRestoreSection } from "./BackupRestoreSection";
import { CsvExportModal } from "./CsvExportModal";
import { CsvImportModal } from "./CsvImportModal";
import { SetCatalogManager } from "./SetCatalogManager";

interface DataSyncViewProps {
  cards: CardRow[];
  collectionNamesById: Record<string, string>;
}

export function DataSyncView({ cards, collectionNamesById }: DataSyncViewProps) {
  const router = useRouter();
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [showCsvExport, setShowCsvExport] = useState(false);
  const [syncingPrices, setSyncingPrices] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncDetails, setSyncDetails] = useState<{
    skipReasons?: {
      locked: number;
      fresh: number;
      noData: number;
      lowConfidencePreserved: number;
    };
    errors?: string[];
  } | null>(null);
  const [backfillingImages, setBackfillingImages] = useState(false);
  const [imageProgress, setImageProgress] = useState<string | null>(null);
  const [imageMessage, setImageMessage] = useState<string | null>(null);

  const missingImageCount = useMemo(
    () => cards.filter((c) => c.status !== "sold" && !c.imageUrl).length,
    [cards]
  );

  async function handleImageBackfill() {
    setBackfillingImages(true);
    setImageMessage(null);
    setImageProgress(null);
    try {
      const summary = await runBackgroundJob<{
        processed: number;
        updated: number;
        skipped: number;
        remainingMissing: number;
      }>(
        "images_backfill",
        {},
        {
          onProgress: (job) => {
            if (job.total > 0) {
              setImageProgress(`Checking ${job.progress} / ${job.total}…`);
            }
          },
        }
      );
      setImageMessage(
        `Image backfill complete: ${summary.updated} updated, ${summary.skipped} skipped, ${summary.remainingMissing} still missing.`
      );
      router.refresh();
    } catch (err) {
      setImageMessage(err instanceof Error ? err.message : "Failed to backfill missing images.");
    } finally {
      setBackfillingImages(false);
      setImageProgress(null);
    }
  }

  async function handlePriceSync() {
    setSyncingPrices(true);
    setSyncMessage(null);
    setSyncDetails(null);
    try {
      const summary = await runBackgroundJob<{
        updated: number;
        skipped: number;
        failed: number;
        skipReasons?: {
          locked: number;
          fresh: number;
          noData: number;
          lowConfidencePreserved: number;
        };
        errors?: string[];
      }>("price_sync", { force: true });
      setSyncMessage(
        `Price sync complete: ${summary.updated} updated, ${summary.skipped} skipped, ${summary.failed} failed.`
      );
      setSyncDetails({
        skipReasons: summary.skipReasons,
        errors: summary.errors?.slice(0, 5),
      });
      router.refresh();
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : "Failed to run price sync.");
    } finally {
      setSyncingPrices(false);
    }
  }

  function handleExportCsv(columns?: CsvExportColumn[]) {
    const csv = cardsToCsv(cards, collectionNamesById, columns);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `waxly-collection-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setShowCsvExport(false);
  }

  return (
    <AppShell
      title="Data & Sync"
      needsSetup={false}
      subtitle="CSV import/export, JSON vault backups, offline set catalogs, and price & image sync"
    >
      <Tabs defaultValue="csv" className="space-y-4">
        <TabsList>
          <TabsTrigger value="csv" className="gap-1.5">
            <FileSpreadsheet className="h-4 w-4" />
            CSV Import &amp; Export
          </TabsTrigger>
          <TabsTrigger value="backup" className="gap-1.5">
            <HardDrive className="h-4 w-4" />
            Vault Backup
          </TabsTrigger>
          <TabsTrigger value="catalogs" className="gap-1.5">
            <Layers className="h-4 w-4" />
            Set Catalogs
          </TabsTrigger>
          <TabsTrigger value="sync" className="gap-1.5">
            <RefreshCw className="h-4 w-4" />
            Sync &amp; Images
          </TabsTrigger>
        </TabsList>

        <TabsContent value="csv" className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Upload className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Import Cards from CSV
              </CardTitle>
              <CardDescription>
                Bulk-import cards from ManaBox, TCGplayer, Moxfield, or custom column mappings with
                optional duplicate merging.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                onClick={() => setShowCsvImport(true)}
                className="h-9 gap-1.5 font-semibold"
              >
                <Upload className="h-4 w-4" />
                Open CSV Importer
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Download className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Export Vault to CSV
              </CardTitle>
              <CardDescription>
                Export your {cards.length} owned cards to RFC-4180 CSV with customizable columns and
                saved export presets.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                variant="outline"
                disabled={cards.length === 0}
                onClick={() => setShowCsvExport(true)}
                className="h-9 gap-1.5"
              >
                <Download className="h-4 w-4" />
                Configure &amp; Export CSV
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="backup">
          <BackupRestoreSection />
        </TabsContent>

        <TabsContent value="catalogs">
          <SetCatalogManager />
        </TabsContent>

        <TabsContent value="sync" className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <RefreshCw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Vault Price Sync
              </CardTitle>
              <CardDescription>
                Refresh market valuations for unlocked cards using Scryfall, TCGdex, TCGCSV,
                130point, COMC, and PSA APR. Configure SearXNG and daily sync schedule in{" "}
                <Link href="/settings" className="text-amber-500 underline hover:text-amber-400">
                  Configuration
                </Link>
                .
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                type="button"
                disabled={syncingPrices}
                onClick={handlePriceSync}
                className="h-9 gap-1.5 font-semibold"
              >
                {syncingPrices ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {syncingPrices ? "Syncing Prices…" : "Sync Prices Now"}
              </Button>
              {syncMessage && (
                <p className="text-xs text-muted-foreground" role="status">
                  {syncMessage}
                </p>
              )}
              {syncDetails?.skipReasons && (
                <p className="text-xs text-muted-foreground">
                  Diagnostics: {syncDetails.skipReasons.locked} locked ·{" "}
                  {syncDetails.skipReasons.noData} no new sales ·{" "}
                  {syncDetails.skipReasons.lowConfidencePreserved} low-confidence preserved
                </p>
              )}
              {syncDetails?.errors && syncDetails.errors.length > 0 && (
                <ul className="list-disc space-y-0.5 ps-4 text-xs text-rose-500 dark:text-rose-400">
                  {syncDetails.errors.map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ImagePlus className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Auto-Fill Missing Images
              </CardTitle>
              <CardDescription>
                Automatically attach artwork from Tier 1 catalogs and Tier 2 SearXNG (when
                configured) for the {missingImageCount} active card(s) missing artwork. Matches at{" "}
                <strong>90% confidence or higher</strong> are applied automatically; lower scores
                are flagged for manual review inside Card Details. Existing photos and custom URLs
                are never overwritten.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                type="button"
                variant="outline"
                disabled={backfillingImages || missingImageCount === 0}
                onClick={handleImageBackfill}
                className="h-9 gap-1.5 font-semibold"
              >
                {backfillingImages ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                {backfillingImages
                  ? (imageProgress ?? "Filling Images…")
                  : missingImageCount === 0
                    ? "All Cards Have Artwork"
                    : `Auto-Fill Missing (${missingImageCount})`}
              </Button>
              {imageMessage && (
                <p className="text-xs text-muted-foreground" role="status">
                  {imageMessage}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {showCsvImport && (
        <CsvImportModal
          onClose={() => setShowCsvImport(false)}
          onImported={() => {
            setShowCsvImport(false);
            router.refresh();
          }}
        />
      )}

      {showCsvExport && (
        <CsvExportModal
          cardCount={cards.length}
          onClose={() => setShowCsvExport(false)}
          onExport={handleExportCsv}
        />
      )}
    </AppShell>
  );
}
