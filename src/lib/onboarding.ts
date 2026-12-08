import { eq } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { cards } from "@/db/schema";
import {
  parseCustomCategoriesSetting,
  resolveActiveCategories,
  type CustomCategoryDef,
} from "./categories";
import { getEffectiveSetting } from "./settings";

export interface UserOnboardingState {
  needsSetup: boolean;
  activeCategories: string[];
  customCategories: CustomCategoryDef[];
}

/**
 * Checks whether the user has configured any active games/sports or already owns cards.
 * Used across AppShell and App Router pages to enforce a consistent first-run setup gate.
 */
export function getUserOnboardingState(db: WaxlyDb, userId: string): UserOnboardingState {
  const ownedCategories = db
    .selectDistinct({ category: cards.category })
    .from(cards)
    .where(eq(cards.userId, userId))
    .all()
    .map((r) => r.category);

  const enabledRaw = getEffectiveSetting(db, "enabled_categories", userId).value;
  const customRaw = getEffectiveSetting(db, "custom_categories", userId).value;
  const customCategories = parseCustomCategoriesSetting(customRaw);
  const { activeCategories, needsOnboarding } = resolveActiveCategories({
    enabledCategoriesRaw: enabledRaw,
    ownedCategories,
  });

  return {
    needsSetup: needsOnboarding,
    activeCategories,
    customCategories,
  };
}
