"use client";

import { Select } from "@/components/ui/select";
import {
  BUY_THESES,
  BUY_THESIS_LABELS,
  type CardCategory,
} from "@/lib/cardConstants";

interface CardAttributesSectionProps {
  category: CardCategory;
  buyThesis: string;
  onBuyThesisChange: (val: string) => void;
  finish: string;
  onFinishChange: (val: string) => void;
  player: string;
  onPlayerChange: (val: string) => void;
  team: string;
  onTeamChange: (val: string) => void;
  parallel: string;
  onParallelChange: (val: string) => void;
  variation?: string;
  onVariationChange?: (val: string) => void;
  serialNumber?: string;
  onSerialNumberChange?: (val: string) => void;
  isRookie: boolean;
  onIsRookieChange: (val: boolean) => void;
  gradeCompany: string;
  onGradeCompanyChange: (val: string) => void;
  gradeValue: string;
  onGradeValueChange: (val: string) => void;
}

export function CardAttributesSection({
  category,
  buyThesis,
  onBuyThesisChange,
  finish,
  onFinishChange,
  player,
  onPlayerChange,
  team,
  onTeamChange,
  parallel,
  onParallelChange,
  variation = "",
  onVariationChange,
  serialNumber = "",
  onSerialNumberChange,
  isRookie,
  onIsRookieChange,
  gradeCompany,
  onGradeCompanyChange,
  gradeValue,
  onGradeValueChange,
}: CardAttributesSectionProps) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-foreground/90">
            Buy Thesis (Journal)
          </label>
          <Select
            value={buyThesis}
            onChange={(e) => onBuyThesisChange(e.target.value)}
            aria-label="Buy Thesis"
          >
            <option value="">None</option>
            {BUY_THESES.map((t) => (
              <option key={t} value={t}>
                {BUY_THESIS_LABELS[t]}
              </option>
            ))}
          </Select>
        </div>

        {(category === "mtg" || category === "pokemon") && (
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">Finish</label>
            <Select
              value={finish}
              onChange={(e) => onFinishChange(e.target.value)}
            >
              <option value="nonfoil">Nonfoil</option>
              <option value="foil">Foil</option>
              <option value="etched">Etched Foil</option>
            </Select>
          </div>
        )}
      </div>

      {category !== "mtg" && category !== "pokemon" && (
        <div className="space-y-3 rounded-xl border border-border bg-background p-3">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Sports Details
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={player}
              onChange={(e) => onPlayerChange(e.target.value)}
              placeholder="Player"
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <input
              value={team}
              onChange={(e) => onTeamChange(e.target.value)}
              placeholder="Team"
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <input
              value={parallel}
              onChange={(e) => onParallelChange(e.target.value)}
              placeholder="Parallel (e.g. Silver Prizm)"
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            {onVariationChange && (
              <input
                value={variation}
                onChange={(e) => onVariationChange(e.target.value)}
                placeholder="Variation / Insert (e.g. SP, Downtown)"
                className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            )}
            {onSerialNumberChange && (
              <input
                value={serialNumber}
                onChange={(e) => onSerialNumberChange(e.target.value)}
                placeholder="Serial # (e.g. /99, 1/1)"
                className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            )}
            <label className="flex items-center gap-2 text-sm text-foreground/90">
              <input
                type="checkbox"
                checked={isRookie}
                onChange={(e) => onIsRookieChange(e.target.checked)}
                className="h-4 w-4 rounded border-input bg-background"
              />
              Rookie Card (RC)
            </label>
            <input
              value={gradeCompany}
              onChange={(e) => onGradeCompanyChange(e.target.value)}
              placeholder="Grade Co. (PSA, BGS)"
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <input
              value={gradeValue}
              onChange={(e) => onGradeValueChange(e.target.value)}
              placeholder="Grade (e.g. 10, 9.5)"
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
        </div>
      )}
    </>
  );
}
