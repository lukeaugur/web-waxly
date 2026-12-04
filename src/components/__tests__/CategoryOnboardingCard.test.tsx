import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CategoryOnboardingCard } from "../settings/CategoryOnboardingCard";

describe("CategoryOnboardingCard", () => {
  it("lets users toggle built-in games, add a custom game, and save", () => {
    const onSave = vi.fn();
    render(<CategoryOnboardingCard mode="onboarding" initialEnabled={[]} onSaveCategories={onSave} />);

    fireEvent.click(screen.getByRole("button", { name: "MTG" }));
    fireEvent.click(screen.getByRole("button", { name: "Marvel" }));

    fireEvent.change(screen.getByLabelText("Add Custom Game or Category"), {
      target: { value: "Sorcery" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add Custom/i }));

    fireEvent.click(screen.getByRole("button", { name: /Save & Start Adding Cards/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const [, enabledIds, customCats] = onSave.mock.calls[0];
    expect(enabledIds).toEqual(["mtg", "marvel", "sorcery"]);
    expect(customCats).toEqual([{ id: "sorcery", label: "Sorcery", group: "tcg" }]);
  });
});
