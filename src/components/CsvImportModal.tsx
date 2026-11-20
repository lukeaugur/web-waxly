"use client";

import { useState } from "react";
import { Upload, X } from "lucide-react";

interface CsvImportModalProps {
  onClose: () => void;
  onImported: () => void;
}

const SAMPLE_CSV = `category,name,set_name,card_number,year,condition,quantity,cost_basis,market_value,player,team,is_rookie,finish
mtg,"Lightning Bolt",Alpha,161,1993,LP,1,250.00,320.00,,,nonfoil
baseball,"Ken Griffey Jr.",Upper Deck,1,1989,GRADED,1,120.00,195.00,Ken Griffey Jr.,Seattle Mariners,true,`;

export function CsvImportModal({ onClose, onImported }: CsvImportModalProps) {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const [importing, setImporting] = useState(false);
  const [mergeDuplicates, setMergeDuplicates] = useState(true);
  const [result, setResult] = useState<{
    imported: number;
    merged: number;
    errors: Array<{ line: number; message: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsv(text);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, mergeDuplicates }),
      });
      const data = (await res.json()) as {
        imported?: number;
        merged?: number;
        errors?: Array<{ line: number; message: string }>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Import failed");
      }
      setResult({
        imported: data.imported ?? 0,
        merged: data.merged ?? 0,
        errors: data.errors ?? [],
      });
      if (
        ((data.imported ?? 0) > 0 || (data.merged ?? 0) > 0) &&
        (data.errors ?? []).length === 0
      ) {
        onImported();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import CSV"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Bulk CSV Import</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleImport} className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-zinc-400">
              Paste CSV rows or upload a <code>.csv</code> file. Required: <code>category</code>,{" "}
              <code>name</code>.
            </p>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700">
              <Upload className="h-3.5 w-3.5" />
              Choose File
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <textarea
            rows={8}
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs text-zinc-200 focus:border-amber-400/60 focus:outline-none"
          />

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={mergeDuplicates}
              onChange={(e) => setMergeDuplicates(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950 accent-amber-400"
            />
            Merge duplicate cards (increment quantity if matching card exists)
          </label>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-sm">
              <p className="font-medium text-emerald-400">
                Imported {result.imported} card(s)
                {result.merged > 0 ? ` (merged ${result.merged} duplicate(s))` : ""}.
              </p>
              {result.errors.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-amber-300">
                  {result.errors.map((err) => (
                    <li key={err.line}>
                      Line {err.line}: {err.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={result && result.imported > 0 ? onImported : onClose}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              {result && result.imported > 0 ? "Done" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={importing}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {importing ? "Importing..." : "Import Cards"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
