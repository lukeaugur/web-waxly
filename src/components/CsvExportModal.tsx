"use client";

import { useState } from "react";
import { ArrowRight, Download, SlidersHorizontal, X } from "lucide-react";
import { CSV_FIELDS, type CsvExportColumn, type CsvFieldKey } from "@/lib/csv";
import { CsvPresetBar } from "./CsvPresetBar";

interface CsvExportModalProps {
  cardCount: number;
  onClose: () => void;
  onExport: (customColumns?: CsvExportColumn[]) => void;
}

interface ExportFieldState {
  key: CsvFieldKey;
  label: string;
  enabled: boolean;
  header: string;
}

export function CsvExportModal({ cardCount, onClose, onExport }: CsvExportModalProps) {
  const [customizeFields, setCustomizeFields] = useState(false);
  const [fields, setFields] = useState<ExportFieldState[]>(() =>
    CSV_FIELDS.map((f) => ({
      key: f.key,
      label: f.label,
      enabled: true,
      header: f.key,
    }))
  );

  const selectedColumns: CsvExportColumn[] = fields
    .filter((f) => f.enabled)
    .map((f) => ({ key: f.key, header: f.header.trim() || f.key }));

  function handleDownload() {
    if (customizeFields) {
      if (selectedColumns.length === 0) return;
      onExport(selectedColumns);
    } else {
      onExport();
    }
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export CSV"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Export CSV</h2>
            <p className="text-xs text-muted-foreground">
              Exporting {cardCount} filtered card{cardCount === 1 ? "" : "s"}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5">
          <span className="text-xs text-foreground/90">
            {customizeFields
              ? "Select fields on the left and customize CSV column headers on the right."
              : "Standard industry format includes all 19 Waxly columns."}
          </span>
          <button
            type="button"
            onClick={() => setCustomizeFields((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              customizeFields
                ? "border-amber-400/60 bg-amber-400/15 text-amber-700 dark:text-amber-300"
                : "border-input bg-muted text-foreground hover:bg-zinc-700"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {customizeFields ? "Standard Export" : "Customize Fields"}
          </button>
        </div>

        {customizeFields && (
          <div className="mb-4 rounded-xl border border-border bg-background p-3">
            <CsvPresetBar
              direction="export"
              onApplyPreset={(preset) => {
                if (!preset.exportColumns) return;
                const byKey = new Map(preset.exportColumns.map((c) => [c.key, c.header]));
                setFields(
                  CSV_FIELDS.map((f) => ({
                    key: f.key,
                    label: f.label,
                    enabled: byKey.has(f.key),
                    header: byKey.get(f.key) ?? f.key,
                  }))
                );
              }}
              onBuildSavePayload={() => ({
                exportColumns: selectedColumns,
              })}
            />
            <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Waxly Field</span>
              <span />
              <span>Export Column Name</span>
            </div>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {fields.map((field, idx) => (
                <div
                  key={field.key}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5"
                >
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={field.enabled}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, enabled: e.target.checked } : item
                          )
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
                    />
                    <span>{field.label}</span>
                  </label>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    aria-label={`Export header for ${field.label}`}
                    value={field.header}
                    disabled={!field.enabled}
                    onChange={(e) =>
                      setFields((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, header: e.target.value } : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-input bg-background px-2.5 py-1 text-xs text-foreground disabled:opacity-40 focus:border-amber-400/60 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground/90 hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={customizeFields && selectedColumns.length === 0}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {customizeFields ? "Download Custom CSV" : "Download Standard CSV"}
          </button>
        </div>
      </div>
    </div>
  );
}
