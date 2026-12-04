"use client";

import { useRef, useState } from "react";
import { Download, HardDrive, Loader2, Upload } from "lucide-react";

export function BackupRestoreSection() {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [restoring, setRestoring] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      restoreMode === "replace" &&
      typeof window !== "undefined" &&
      !window.confirm(
        "Replace all existing cards, binders, snapshots, and sales with this backup?"
      )
    ) {
      if (backupInputRef.current) backupInputRef.current.value = "";
      return;
    }

    setRestoring(true);
    setRestoreMessage(null);
    try {
      const text = await file.text();
      const backup = JSON.parse(text) as unknown;
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: restoreMode, backup }),
      });
      const data = (await res.json()) as {
        error?: string;
        cardsCount?: number;
        collectionsCount?: number;
      };
      if (!res.ok) {
        throw new Error(data.error || "Restore failed");
      }
      setRestoreMessage(
        `Restored ${data.cardsCount ?? 0} cards and ${data.collectionsCount ?? 0} binders (${restoreMode} mode).`
      );
    } catch (err) {
      setRestoreMessage(err instanceof Error ? err.message : "Invalid backup file");
    } finally {
      setRestoring(false);
      if (backupInputRef.current) backupInputRef.current.value = "";
    }
  }

  return (
    <section
      aria-label="Vault Backup and Restore"
      className="rounded-2xl border border-border bg-card p-6"
    >
      <div className="mb-4 flex items-center gap-2">
        <HardDrive className="h-5 w-5 text-amber-400" />
        <div>
          <h3 className="text-base font-semibold text-foreground">Vault Backup &amp; Restore</h3>
          <p className="text-xs text-muted-foreground">
            Export or restore your complete local vault (binders, cards, price snapshots, and
            sales). API keys and local uploaded photos in{" "}
            <code className="text-foreground/90">data/uploads/</code> are excluded.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background p-4">
        <a
          href="/api/backup"
          download
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
        >
          <Download className="h-4 w-4" />
          Download JSON Backup
        </a>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={restoreMode}
            onChange={(e) => setRestoreMode(e.target.value as "merge" | "replace")}
            aria-label="Restore mode"
            className="rounded-xl border border-input bg-card px-3 py-2 text-xs text-foreground"
          >
            <option value="merge">Merge (keep existing)</option>
            <option value="replace">Replace (overwrite vault)</option>
          </select>

          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreBackup}
            className="hidden"
            aria-label="Select backup JSON file"
          />
          <button
            type="button"
            disabled={restoring}
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-input bg-card px-3.5 py-2 text-sm font-medium text-foreground transition hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300 disabled:opacity-50"
          >
            {restoring ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {restoring ? "Restoring..." : "Restore Backup"}
          </button>
        </div>
      </div>

      {restoreMessage && (
        <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          {restoreMessage}
        </p>
      )}
    </section>
  );
}
