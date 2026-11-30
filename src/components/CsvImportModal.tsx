"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Plus, RotateCcw, SlidersHorizontal, Trash2, Upload, X } from "lucide-react";
import {
  CSV_FIELDS,
  inspectCsvPreview,
  parseCardsCsv,
  suggestCsvColumnMappings,
  type CsvColumnMappingPair,
  type CsvFieldKey,
} from "@/lib/csv";
import { CsvPresetBar } from "./CsvPresetBar";

interface CsvImportModalProps {
  onClose: () => void;
  onImported: () => void;
}

const SAMPLE_CSV = `category,name,set_name,card_number,year,condition,quantity,cost_basis,market_value,player,team,is_rookie,finish
mtg,"Lightning Bolt",Alpha,161,1993,LP,1,250.00,320.00,,,nonfoil
baseball,"Ken Griffey Jr.",Upper Deck,1,1989,GRADED,1,120.00,195.00,Ken Griffey Jr.,Seattle Mariners,true,`;

function buildSuggestedPairs(csvText: string): CsvColumnMappingPair[] {
  const { headers } = inspectCsvPreview(csvText);
  const suggested = suggestCsvColumnMappings(headers);
  return headers.map((sourceHeader) => ({
    sourceHeader,
    targetField: suggested[sourceHeader] ?? "",
  }));
}

export function CsvImportModal({ onClose, onImported }: CsvImportModalProps) {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const [importing, setImporting] = useState(false);
  const [mergeDuplicates, setMergeDuplicates] = useState(true);
  const [customizeFields, setCustomizeFields] = useState(false);
  const [mappingPairs, setMappingPairs] = useState<CsvColumnMappingPair[]>(() =>
    buildSuggestedPairs(SAMPLE_CSV)
  );
  const [result, setResult] = useState<{
    imported: number;
    merged: number;
    errors: Array<{ line: number; message: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => inspectCsvPreview(csv), [csv]);

  const liveValidation = useMemo(() => {
    if (!customizeFields) return null;
    const mappedTargets = new Set(
      mappingPairs
        .filter((p) => p.sourceHeader && p.targetField)
        .map((p) => p.targetField)
    );
    const missingRequired: string[] = [];
    if (!mappedTargets.has("category")) missingRequired.push("Category");
    if (!mappedTargets.has("name")) missingRequired.push("Card Name");
    const parsed = parseCardsCsv(csv, mappingPairs);
    return {
      missingRequired,
      validCount: parsed.rows.length,
      errorCount: parsed.errors.length,
      firstErrors: parsed.errors.slice(0, 2),
    };
  }, [csv, customizeFields, mappingPairs]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    setMappingPairs(buildSuggestedPairs(text));
  }

  function handleToggleCustomize() {
    if (!customizeFields) {
      setMappingPairs(buildSuggestedPairs(csv));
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
        columnMapping?: CsvColumnMappingPair[];
      } = { csv, mergeDuplicates };
      if (customizeFields) {
        payload.columnMapping = mappingPairs.filter((p) => p.sourceHeader && p.targetField);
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
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Bulk CSV Import</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleImport} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {customizeFields
                ? "Select any CSV column on the left and map it to a Waxly field on the right."
                : "Standard industry CSV format or customize column mappings."}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleCustomize}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  customizeFields
                    ? "border-amber-400/60 bg-amber-400/15 text-amber-700 dark:text-amber-300"
                    : "border-input bg-muted text-foreground hover:bg-zinc-700"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {customizeFields ? "Standard Import" : "Customize Fields"}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-muted px-3 py-1.5 text-xs font-medium text-foreground hover:bg-zinc-700">
                <Upload className="h-3.5 w-3.5" />
                Choose File
                <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>

          {customizeFields && preview.headers.length > 0 && (
            <div className="rounded-xl border border-border bg-background p-3">
              <CsvPresetBar
                direction="import"
                onApplyPreset={(preset) => {
                  if (preset.importMapping && preset.importMapping.length > 0) {
                    setMappingPairs(preset.importMapping);
                  }
                }}
                onBuildSavePayload={() => ({
                  importMapping: mappingPairs.filter((p) => p.sourceHeader),
                })}
              />
              <div className="mb-2 flex items-center justify-between px-1">
                <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>CSV File Column</span>
                  <span />
                  <span>Waxly Field</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMappingPairs(buildSuggestedPairs(csv))}
                  className="ml-2 inline-flex items-center gap-1 rounded border border-input px-2 py-0.5 text-[11px] text-foreground/90 hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300"
                >
                  <RotateCcw className="h-3 w-3" />
                  Auto-Map
                </button>
              </div>

              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {mappingPairs.map((pair, idx) => {
                  const sample = pair.sourceHeader ? preview.sampleValues[pair.sourceHeader] : "";
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <select
                          aria-label={`Source CSV column row ${idx + 1}`}
                          value={pair.sourceHeader}
                          onChange={(e) =>
                            setMappingPairs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, sourceHeader: e.target.value } : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-xs text-foreground focus:border-amber-400/60 focus:outline-none"
                        >
                          <option value="">-- Select CSV Column --</option>
                          {preview.headers.map((header) => (
                            <option key={header} value={header}>
                              {header}
                            </option>
                          ))}
                        </select>
                        {sample && (
                          <p className="mt-0.5 truncate px-1 text-[10px] text-muted-foreground">
                            e.g. {sample}
                          </p>
                        )}
                      </div>

                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />

                      <select
                        aria-label={`Waxly target field row ${idx + 1}`}
                        value={pair.targetField}
                        onChange={(e) =>
                          setMappingPairs((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, targetField: e.target.value as CsvFieldKey | "" }
                                : item
                            )
                          )
                        }
                        className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-xs text-foreground focus:border-amber-400/60 focus:outline-none"
                      >
                        <option value="">-- Skip / Ignore --</option>
                        {CSV_FIELDS.map((field) => (
                          <option key={field.key} value={field.key}>
                            {field.label}
                            {field.required ? " *" : ""}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        aria-label={`Remove mapping row ${idx + 1}`}
                        onClick={() =>
                          setMappingPairs((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setMappingPairs((prev) => [...prev, { sourceHeader: "", targetField: "" }])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-input bg-card px-2.5 py-1 text-xs text-foreground hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Mapping
                </button>

                {liveValidation && (
                  <div className="text-[11px]">
                    {liveValidation.missingRequired.length > 0 ? (
                      <span className="text-amber-700 dark:text-amber-300">
                        Required: {liveValidation.missingRequired.join(", ")}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        Preview:{" "}
                        <strong className="text-emerald-400">
                          {liveValidation.validCount} valid
                        </strong>
                        {liveValidation.errorCount > 0 && (
                          <>
                            {" • "}
                            <strong className="text-rose-400">
                              {liveValidation.errorCount} invalid
                            </strong>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {liveValidation && liveValidation.firstErrors.length > 0 && (
                <p className="mt-1.5 text-[11px] text-rose-700 dark:text-rose-300">
                  Line {liveValidation.firstErrors[0].line}:{" "}
                  {liveValidation.firstErrors[0].message}
                </p>
              )}
            </div>
          )}

          <textarea
            rows={customizeFields ? 4 : 8}
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            className="w-full rounded-lg border border-input bg-background p-3 font-mono text-xs text-foreground focus:border-amber-400/60 focus:outline-none"
          />

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground/90">
            <input
              type="checkbox"
              checked={mergeDuplicates}
              onChange={(e) => setMergeDuplicates(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
            />
            Merge duplicate cards (increment quantity if matching card exists)
          </label>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-lg border border-input bg-background p-3 text-sm">
              <p className="font-medium text-emerald-400">
                Imported {result.imported} card(s)
                {result.merged > 0 ? ` (merged ${result.merged} duplicate(s))` : ""}.
              </p>
              {result.errors.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-amber-700 dark:text-amber-300">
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
              className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground/90 hover:bg-muted"
            >
              {result && result.imported > 0 ? "Done" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={
                importing ||
                Boolean(customizeFields && liveValidation && liveValidation.missingRequired.length > 0)
              }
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
