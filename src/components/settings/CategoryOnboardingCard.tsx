"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Gamepad2, Plus, Sparkles } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BUILT_IN_CATEGORY_CATALOG,
  CATEGORY_GROUP_LABELS,
  slugifyCategoryLabel,
  type CategoryGroup,
  type CustomCategoryDef,
} from "@/lib/categories";
import type { SettingKey } from "@/lib/validation";

interface CategoryOnboardingCardProps {
  mode?: "onboarding" | "settings";
  initialEnabled: string[];
  initialCustomCategories?: CustomCategoryDef[];
  savingKey?: string | null;
  errorMessage?: string | null;
  onSaveCategories: (
    patch: Partial<Record<SettingKey, string>>,
    enabledIds: string[],
    customCategories: CustomCategoryDef[]
  ) => Promise<void> | void;
}

const GROUPS: CategoryGroup[] = ["tcg", "sports", "entertainment"];

export function CategoryOnboardingCard({
  mode = "onboarding",
  initialEnabled,
  initialCustomCategories = [],
  savingKey = null,
  errorMessage = null,
  onSaveCategories,
}: CategoryOnboardingCardProps) {
  const [selected, setSelected] = useState<string[]>(initialEnabled);
  const [customCategories, setCustomCategories] =
    useState<CustomCategoryDef[]>(initialCustomCategories);
  const [customName, setCustomName] = useState("");
  const [customGroup, setCustomGroup] = useState<CategoryGroup>("tcg");
  const [localSaving, setLocalSaving] = useState(false);

  const isBusy = localSaving || savingKey !== null;

  function toggleCategory(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    const label = customName.trim();
    if (!label) return;
    const id = slugifyCategoryLabel(label);
    const existsBuiltIn = BUILT_IN_CATEGORY_CATALOG.some((c) => c.id === id);
    const existsCustom = customCategories.some((c) => c.id === id);

    let nextCustom = customCategories;
    if (!existsBuiltIn && !existsCustom) {
      nextCustom = [...customCategories, { id, label, group: customGroup }];
      setCustomCategories(nextCustom);
    }
    if (!selected.includes(id)) {
      setSelected((prev) => [...prev, id]);
    }
    setCustomName("");
  }

  async function handleSave() {
    setLocalSaving(true);
    try {
      await onSaveCategories(
        {
          enabled_categories: JSON.stringify(selected),
          custom_categories: JSON.stringify(customCategories),
        },
        selected,
        customCategories
      );
    } finally {
      setLocalSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-input bg-background text-foreground/90">
              {mode === "onboarding" ? (
                <Sparkles className="h-4 w-4 text-amber-500" />
              ) : (
                <Gamepad2 className="h-4 w-4 text-amber-500" />
              )}
            </div>
            <div>
              <CardTitle>
                {mode === "onboarding"
                  ? "Configure Your Collection: TCG, Sports & Entertainment"
                  : "Active Card Games & Sports"}
              </CardTitle>
              <CardDescription>
                {mode === "onboarding"
                  ? "Select what you collect so Waxly only shows relevant charts, filters, and set catalogs. You can change this or add custom games anytime."
                  : "Enable or disable card games, sports, and custom categories shown across Overview, Collection, and Set Catalogs."}
              </CardDescription>
            </div>
          </div>
          <span className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground tabular-nums">
            {selected.length} selected
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {GROUPS.map((group) => {
          const items = [
            ...BUILT_IN_CATEGORY_CATALOG.filter((c) => c.group === group),
            ...customCategories
              .filter((c) => c.group === group)
              .map((c) => ({ id: c.id, label: c.label, group: c.group, description: "Custom" })),
          ];
          return (
            <div key={group} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {CATEGORY_GROUP_LABELS[group]}
              </h3>
              <div className="flex flex-wrap gap-2">
                {items.map((item) => {
                  const active = selected.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleCategory(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:active:scale-[0.98] ${
                        active
                          ? "border-amber-400/60 bg-amber-400/15 text-amber-800 dark:text-amber-200"
                          : "border-border bg-background text-muted-foreground hover:border-border/80 hover:text-foreground"
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-amber-500" />}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        <form
          onSubmit={handleAddCustom}
          className="flex flex-wrap items-end gap-2.5 rounded-xl border border-border bg-background p-3.5"
        >
          <div className="min-w-[180px] flex-1 space-y-1">
            <label htmlFor="custom-category-name" className="block text-xs font-medium text-foreground/90">
              Add Custom Game or Category
            </label>
            <input
              id="custom-category-name"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Sorcery, MetaZoo, Garbage Pail Kids"
              className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="custom-category-group" className="block text-xs font-medium text-foreground/90">
              Group
            </label>
            <select
              id="custom-category-group"
              value={customGroup}
              onChange={(e) => setCustomGroup(e.target.value as CategoryGroup)}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            >
              <option value="tcg">TCG</option>
              <option value="sports">Sports</option>
              <option value="entertainment">Entertainment</option>
            </select>
          </div>
          <Button type="submit" variant="outline" size="lg" disabled={!customName.trim()}>
            <Plus className="h-3.5 w-3.5" />
            Add Custom
          </Button>
        </form>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
          >
            {errorMessage}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-muted-foreground">
            {mode === "onboarding"
              ? "Tip: You can also import a CSV or scan cards right after saving."
              : "Adding or importing cards in another game automatically activates it here."}
          </p>
          <div className="flex items-center gap-2.5">
            {mode === "onboarding" && (
              <Link
                href="/collection"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                Skip to Collection
              </Link>
            )}
            <Button
              type="button"
              size="lg"
              disabled={isBusy || selected.length === 0}
              onClick={() => void handleSave()}
            >
              {isBusy
                ? "Saving..."
                : mode === "onboarding"
                  ? "Save & Start Adding Cards"
                  : "Save Active Games"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
