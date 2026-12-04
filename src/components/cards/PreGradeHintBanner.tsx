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
        <span className="font-semibold text-amber-700 dark:text-amber-300">AI Pre-Grade Condition Hint</span>
        {preGrade.estimatedGrade && (
          <span className="rounded-md border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-200">
            Est. {preGrade.estimatedGrade}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-foreground/90 sm:grid-cols-4">
        {preGrade.centering && (
          <div>
            <span className="text-muted-foreground">Centering:</span> {preGrade.centering}
          </div>
        )}
        {preGrade.corners && (
          <div>
            <span className="text-muted-foreground">Corners:</span> {preGrade.corners}
          </div>
        )}
        {preGrade.edges && (
          <div>
            <span className="text-muted-foreground">Edges:</span> {preGrade.edges}
          </div>
        )}
        {preGrade.surface && (
          <div>
            <span className="text-muted-foreground">Surface:</span> {preGrade.surface}
          </div>
        )}
      </div>
      {preGrade.summary && (
        <p className="mt-1.5 text-muted-foreground">{preGrade.summary}</p>
      )}
    </div>
  );
}
