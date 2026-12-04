"use client";

import { useEffect, useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import type { CsvMappingPreset } from "@/lib/csvPresets";

interface CsvPresetBarProps {
  direction: "import" | "export";
  onApplyPreset: (preset: CsvMappingPreset) => void;
  onBuildSavePayload: () => Partial<Pick<CsvMappingPreset, "importMapping" | "exportColumns">>;
}

export function CsvPresetBar({
  direction,
  onApplyPreset,
  onBuildSavePayload,
}: CsvPresetBarProps) {
  const [presets, setPresets] = useState<CsvMappingPreset[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [presetName, setPresetName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (typeof fetch !== "function") return;
    fetch(`/api/import/csv/presets?direction=${direction}`)
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data: { presets?: CsvMappingPreset[] } | null) => {
        if (active && Array.isArray(data?.presets)) {
          setPresets(data.presets);
        }
      })
      .catch(() => {
        // Ignore transient preset fetch errors
      });
    return () => {
      active = false;
    };
  }, [direction]);

  async function handleSavePreset() {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const res = await fetch("/api/import/csv/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          direction,
          ...onBuildSavePayload(),
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        preset?: CsvMappingPreset;
        presets?: CsvMappingPreset[];
      };
      if (Array.isArray(data.presets)) {
        setPresets(data.presets.filter((p) => p.direction === direction));
      }
      if (data.preset) {
        setSelectedId(data.preset.id);
      }
      setPresetName("");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePreset() {
    if (!selectedId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/import/csv/presets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedId }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { presets?: CsvMappingPreset[] };
      if (Array.isArray(data.presets)) {
        setPresets(data.presets.filter((p) => p.direction === direction));
      }
      setSelectedId("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
      <div className="flex items-center gap-1.5">
        <select
          aria-label={`Saved ${direction} presets`}
          value={selectedId}
          onChange={(e) => {
            const id = e.target.value;
            setSelectedId(id);
            const found = presets.find((p) => p.id === id);
            if (found) onApplyPreset(found);
          }}
          className="rounded-lg border border-input bg-background px-2.5 py-1 text-xs text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Load saved preset...</option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {selectedId && (
          <button
            type="button"
            disabled={busy}
            aria-label="Delete selected preset"
            onClick={handleDeletePreset}
            className="rounded-lg border border-input p-1 text-muted-foreground hover:border-rose-500/40 hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <input
          aria-label={`New ${direction} preset name`}
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          placeholder="Preset name (e.g. TCGplayer)"
          className="w-44 rounded-lg border border-input bg-background px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="button"
          disabled={!presetName.trim() || busy}
          onClick={handleSavePreset}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-400/25 disabled:opacity-40"
        >
          <Bookmark className="h-3 w-3" />
          Save Preset
        </button>
      </div>
    </div>
  );
}
