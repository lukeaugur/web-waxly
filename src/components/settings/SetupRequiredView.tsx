"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CustomCategoryDef } from "@/lib/cardConstants";
import { CategoryOnboardingCard } from "./CategoryOnboardingCard";

interface SetupRequiredViewProps {
  initialEnabled?: string[];
  initialCustomCategories?: CustomCategoryDef[];
  onSaved?: (enabledIds: string[], customCategories: CustomCategoryDef[]) => void;
}

/**
 * Shared first-run onboarding container rendered when no Games & Sports are configured yet.
 */
export function SetupRequiredView({
  initialEnabled = [],
  initialCustomCategories = [],
  onSaved,
}: SetupRequiredViewProps) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSave(
    patch: Record<string, string | undefined>,
    enabledIds: string[],
    nextCustom: CustomCategoryDef[]
  ) {
    setErrorMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setErrorMessage(body?.error || `Failed to save settings (HTTP ${res.status}).`);
        return;
      }
      onSaved?.(enabledIds, nextCustom);
      router.push("/collection");
      router.refresh();
    } catch {
      setErrorMessage("Network error while saving settings. Please try again.");
    }
  }

  return (
    <CategoryOnboardingCard
      mode="onboarding"
      initialEnabled={initialEnabled}
      initialCustomCategories={initialCustomCategories}
      errorMessage={errorMessage}
      onSaveCategories={handleSave}
    />
  );
}
