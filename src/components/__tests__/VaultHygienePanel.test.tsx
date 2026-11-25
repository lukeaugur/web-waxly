import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { VaultHygienePanel } from "../VaultHygienePanel";

describe("VaultHygienePanel", () => {
  it("renders hygiene counts and calls onSelectCard on item click", () => {
    const { container, rerender } = render(
      <VaultHygienePanel
        report={{ zeroCostCount: 0, zeroMarketCount: 0, staleSyncCount: 0, items: [] }}
        onSelectCard={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();

    const onSelectCard = vi.fn();
    rerender(
      <VaultHygienePanel
        report={{
          zeroCostCount: 1,
          zeroMarketCount: 0,
          staleSyncCount: 1,
          items: [{ cardId: "c1", name: "Sol Ring", issues: ["zero_cost"] }],
        }}
        onSelectCard={onSelectCard}
      />
    );

    expect(screen.getByText("1 missing cost basis")).toBeInTheDocument();
    expect(screen.getByText("1 stale (>30D)")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Sol Ring/));
    expect(onSelectCard).toHaveBeenCalledWith("c1");
  });
});
