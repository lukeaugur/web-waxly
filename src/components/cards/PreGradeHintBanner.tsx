"use client";

import type { PreGradeHint } from "@/lib/scanner";

interface PreGradeHintBannerProps {
  preGrade: PreGradeHint;
}

/** Displays AI-estimated centering, corners, edges, and surface pre-grade hints. */
export function PreGradeHintBanner({ preGrade }: PreGradeHintBannerProps) {
  return (
    <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-xs">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-semibold text-amber-300">AI Pre-Grade Condition Hint</span>
        {preGrade.estimatedGrade && (
          <span className="rounded-md border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-semibold text-amber-200">
            Est. {preGrade.estimatedGrade}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-zinc-300 sm:grid-cols-4">
        {preGrade.centering && (
          <div>
            <span className="text-zinc-500">Centering:</span> {preGrade.centering}
          </div>
        )}
        {preGrade.corners && (
          <div>
            <span className="text-zinc-500">Corners:</span> {preGrade.corners}
          </div>
        )}
        {preGrade.edges && (
          <div>
            <span className="text-zinc-500">Edges:</span> {preGrade.edges}
          </div>
        )}
        {preGrade.surface && (
          <div>
            <span className="text-zinc-500">Surface:</span> {preGrade.surface}
          </div>
        )}
      </div>
      {preGrade.summary && (
        <p className="mt-1.5 text-zinc-400">{preGrade.summary}</p>
      )}
    </div>
  );
}
