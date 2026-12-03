"use client";

import type { CatalogSetRow } from "@/db/schema";
import { formatCents } from "@/lib/portfolio";
import type { CatalogCardWithSet } from "@/lib/setCatalog";
import type { CardCategory } from "@/lib/validation";

interface CardSetAndNameFieldsProps {
  category: CardCategory;
  cardName: string;
  onCardNameChange: (name: string) => void;
  showCardSuggestions: boolean;
  onShowCardSuggestionsChange: (show: boolean) => void;
  localCardSuggestions: CatalogCardWithSet[];
  onApplyLocalCard: (item: CatalogCardWithSet) => void;
  setName: string;
  onSetNameChange: (name: string) => void;
  onClearSelectedSet: () => void;
  showSetSuggestions: boolean;
  onShowSetSuggestionsChange: (show: boolean) => void;
  setSuggestions: CatalogSetRow[];
  onSelectSetSuggestion: (s: CatalogSetRow) => void;
  year: string;
  onYearChange: (yr: string) => void;
}

export function CardSetAndNameFields({
  category,
  cardName,
  onCardNameChange,
  showCardSuggestions,
  onShowCardSuggestionsChange,
  localCardSuggestions,
  onApplyLocalCard,
  setName,
  onSetNameChange,
  onClearSelectedSet,
  showSetSuggestions,
  onShowSetSuggestionsChange,
  setSuggestions,
  onSelectSetSuggestion,
  year,
  onYearChange,
}: CardSetAndNameFieldsProps) {
  return (
    <>
      <div className="relative">
        <label className="mb-1 block text-xs font-medium text-foreground/90">
          Card Name *
        </label>
        <input
          required
          value={cardName}
          onFocus={() => onShowCardSuggestionsChange(true)}
          onChange={(e) => {
            onCardNameChange(e.target.value);
            onShowCardSuggestionsChange(true);
          }}
          placeholder={category === "mtg" ? "Sheoldred, the Apocalypse" : "Shohei Ohtani"}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
        {showCardSuggestions && localCardSuggestions.length > 0 && (
          <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-input bg-background p-1 shadow-xl">
            <div className="flex items-center justify-between px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
              <span>Installed Set Printings</span>
              <button
                type="button"
                onClick={() => onShowCardSuggestionsChange(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                Close
              </button>
            </div>
            {localCardSuggestions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onApplyLocalCard(item)}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-muted"
              >
                <span className="truncate">
                  <strong className="text-foreground">{item.name}</strong>
                  <span className="ml-1.5 text-muted-foreground">
                    • {item.setName} {item.cardNumber ? `#${item.cardNumber}` : ""}{" "}
                    {item.year ? `(${item.year})` : ""}
                  </span>
                </span>
                {item.marketValueCents > 0 && (
                  <span className="ml-2 shrink-0 tabular-nums text-amber-700 dark:text-amber-300">
                    {formatCents(item.marketValueCents)}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-foreground/90">Set</label>
          <input
            value={setName}
            onFocus={() => onShowSetSuggestionsChange(true)}
            onChange={(e) => {
              onSetNameChange(e.target.value);
              onClearSelectedSet();
              onShowSetSuggestionsChange(true);
            }}
            placeholder={category === "mtg" ? "Dominaria United" : "Topps Update"}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
          />
          {showSetSuggestions && setSuggestions.length > 0 && (
            <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-input bg-background p-1 shadow-xl">
              <div className="flex items-center justify-between px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <span>Catalog Sets</span>
                <button
                  type="button"
                  onClick={() => onShowSetSuggestionsChange(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Close
                </button>
              </div>
              {setSuggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSetSuggestion(s)}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-muted"
                >
                  <span className="truncate">
                    {s.name}{" "}
                    <span className="font-mono text-[10px] uppercase text-muted-foreground">
                      ({s.setCode})
                    </span>
                  </span>
                  <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                    {s.releaseYear ?? ""} {s.installed ? "• Installed" : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-foreground/90">Year</label>
          <input
            type="number"
            value={year}
            onChange={(e) => onYearChange(e.target.value)}
            placeholder="2023"
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
          />
        </div>
      </div>
    </>
  );
}
