"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, HardDrive, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CsvExportColumn } from "@/lib/csv";
import { AppShell } from "./AppShell";
import { BackupRestoreSection } from "./BackupRestoreSection";
import { CsvExportModal } from "./CsvExportModal";
import { CsvImportModal } from "./CsvImportModal";

interface DataSyncViewProps {
  ownedCardCount: number;
  soldCardCount: number;
}

export function DataSyncView({ ownedCardCount, soldCardCount }: DataSyncViewProps) {
  const router = useRouter();
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [showCsvExport, setShowCsvExport] = useState(false);
  const [includeSoldInExport, setIncludeSoldInExport] = useState(false);

  const exportCardCount = includeSoldInExport
    ? ownedCardCount + soldCardCount
    : ownedCardCount;

  function handleExportCsv(columns?: CsvExportColumn[]) {
    const params = new URLSearchParams();
    if (includeSoldInExport) {
      params.set("includeSold", "true");
    }
    if (columns && columns.length > 0) {
      params.set("columns", JSON.stringify(columns));
    }
    const qs = params.toString();
    const url = qs ? `/api/export/csv?${qs}` : "/api/export/csv";
    const a = document.createElement("a");
    a.href = url;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShowCsvExport(false);
  }

  return (
    <AppShell
      title="Import & Backup"
      needsSetup={false}
      subtitle="CSV import/export and JSON vault backups"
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
                Export your {ownedCardCount.toLocaleString()} owned cards
                {soldCardCount > 0 ? ` (plus ${soldCardCount.toLocaleString()} sold)` : ""} to
                RFC-4180 CSV with customizable columns and saved export presets.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {soldCardCount > 0 && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground/90">
                  <input
                    type="checkbox"
                    checked={includeSoldInExport}
                    onChange={(e) => setIncludeSoldInExport(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-input accent-amber-500"
                  />
                  <span>Include sold (archived) cards ({soldCardCount.toLocaleString()})</span>
                </label>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={exportCardCount === 0}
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
          cardCount={exportCardCount}
          onClose={() => setShowCsvExport(false)}
          onExport={handleExportCsv}
        />
      )}
    </AppShell>
  );
}
