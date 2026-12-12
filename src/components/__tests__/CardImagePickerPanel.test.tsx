// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CardImagePickerPanel } from "../cards/CardImagePickerPanel";

describe("CardImagePickerPanel", () => {
  it("renders candidates, calls onSelect when clicked, and shows Tier 2 action when configured", () => {
    const onSelect = vi.fn();
    const onRetryWithTier2 = vi.fn();
    const onClose = vi.fn();

    render(
      <CardImagePickerPanel
        loading={false}
        saving={false}
        tier2Configured={true}
        error={null}
        candidates={[
          {
            url: "https://cards.scryfall.io/normal/front/1/2/123.jpg",
            source: "scryfall",
            sourceLabel: "Scryfall",
            title: "Lightning Bolt",
            subtitle: "Alpha #161",
          },
        ]}
        onSelect={onSelect}
        onRetryWithTier2={onRetryWithTier2}
        onClose={onClose}
      />
    );

    expect(screen.getByText("Scryfall")).toBeTruthy();
    expect(screen.getByText("Lightning Bolt")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Lightning Bolt/i }));
    expect(onSelect).toHaveBeenCalledWith("https://cards.scryfall.io/normal/front/1/2/123.jpg");

    fireEvent.click(screen.getByRole("button", { name: /Include Web Search/i }));
    expect(onRetryWithTier2).toHaveBeenCalledTimes(1);
  });
});
