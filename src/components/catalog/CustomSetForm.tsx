"use client";

import type { FormEvent } from "react";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, CATEGORY_LABELS, type CardCategory } from "@/lib/cardConstants";

interface CustomSetFormProps {
  customCategory: CardCategory;
  onCategoryChange: (cat: CardCategory) => void;
  customName: string;
  onNameChange: (name: string) => void;
  customYear: string;
  onYearChange: (year: string) => void;
  customChecklist: string;
  onChecklistChange: (text: string) => void;
  busy: boolean;
  onSubmit: (e: FormEvent) => void;
}

export function CustomSetForm({
  customCategory,
  onCategoryChange,
  customName,
  onNameChange,
  customYear,
  onYearChange,
  customChecklist,
  onChecklistChange,
  busy,
  onSubmit,
}: CustomSetFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="mt-4 space-y-3 rounded-xl border border-border bg-background p-4"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-foreground/90">Category</label>
          <select
            aria-label="Custom set category"
            value={customCategory}
            onChange={(e) => onCategoryChange(e.target.value as CardCategory)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-foreground/90">Set Name *</label>
          <input
            required
            aria-label="Custom set name"
            value={customName}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="e.g. Topps Chrome"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-foreground/90">Release Year</label>
          <input
            type="number"
            aria-label="Custom set year"
            value={customYear}
            onChange={(e) => onYearChange(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-foreground/90">
          Checklist (optional — one per line: <code>#1, Shohei Ohtani</code> or card name)
        </label>
        <Textarea
          rows={4}
          aria-label="Custom set checklist"
          value={customChecklist}
          onChange={(e) => onChecklistChange(e.target.value)}
          placeholder={"1, Shohei Ohtani\n150, Paul Skenes"}
          className="min-h-24 max-h-48 bg-background px-3 py-2 font-mono text-xs text-foreground md:text-xs"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
        >
          Save Custom Set
        </button>
      </div>
    </form>
  );
}
