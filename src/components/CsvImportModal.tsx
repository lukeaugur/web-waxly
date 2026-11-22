"use client";

import { useMemo, useState } from "react";
import { ArrowRight, SlidersHorizontal, Upload, X } from "lucide-react";
import {
  CSV_FIELDS,
  inspectCsvPreview,
  suggestCsvColumnMappings,
  type CsvFieldKey,
} from "@/lib/csv";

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
  const [customizeFields, setCustomizeFields] = useState(false);
  const [columnMapping, setColumnMapping] = useState<Record<string, CsvFieldKey | "">>({});
  const [result, setResult] = useState<{
    imported: number;
    merged: number;
    errors: Array<{ line: number; message: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => inspectCsvPreview(csv), [csv]);

  function initSuggestedMapping(csvText: string) {
    const nextPreview = inspectCsvPreview(csvText);
    setColumnMapping(suggestCsvColumnMappings(nextPreview.headers));
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    initSuggestedMapping(text);
  }

  function handleToggleCustomize() {
    if (!customizeFields) {
      initSuggestedMapping(csv);
    }
    setCustomizeFields((prev) => !prev);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    setError(null);
    setResult(null);

    try {
      const payload: {
        csv: string;
        mergeDuplicates: boolean;
        columnMapping?: Record<string, string>;
      } = { csv, mergeDuplicates };
      if (customizeFields) {
        payload.columnMapping = columnMapping;
      }

      const res = await fetch("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-400">
              {customizeFields
                ? "Map each CSV column on the left to a Waxly field on the right."
                : "Standard industry CSV format or customize column mappings."}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleCustomize}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  customizeFields
                    ? "border-amber-400/60 bg-amber-400/15 text-amber-300"
                    : "border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {customizeFields ? "Standard Import" : "Customize Fields"}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700">
                <Upload className="h-3.5 w-3.5" />
                Choose File
                <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>

          {customizeFields && preview.headers.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
              <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <span>CSV File Column</span>
                <span />
                <span>Waxly Field</span>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {preview.headers.map((header) => {
                  const sample = preview.sampleValues[header];
                  return (
                    <div
                      key={header}
                      className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-zinc-200">{header}</p>
                        {sample && (
                          <p className="truncate text-[10px] text-zinc-500">e.g. {sample}</p>
                        )}
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                      <select
                        aria-label={`Map column ${header}`}
                        value={columnMapping[header] ?? ""}
                        onChange={(e) =>
                          setColumnMapping((prev) => ({
                            ...prev,
                            [header]: e.target.value as CsvFieldKey | "",
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-amber-400/60 focus:outline-none"
                      >
                        <option value="">-- Skip / Ignore --</option>
                        {CSV_FIELDS.map((field) => (
                          <option key={field.key} value={field.key}>
                            {field.label}
                            {field.required ? " *" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <textarea
            rows={customizeFields ? 4 : 8}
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
