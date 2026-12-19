"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, HardDrive, Layers, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CardRow } from "@/db/schema";
import { cardsToCsv, type CsvExportColumn } from "@/lib/csv";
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
      subtitle="CSV import/export, JSON vault backups, and offline set catalogs"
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
                Export your {cards.length.toLocaleString()} owned cards to RFC-4180 CSV with customizable columns and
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
