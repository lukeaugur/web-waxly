import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SellSignalsPanel } from "../SellSignalsPanel";

describe("SellSignalsPanel", () => {
  it("returns null when empty and invokes onSelectCard when a signal card is clicked", () => {
    const { container, rerender } = render(
      <SellSignalsPanel signals={[]} onSelectCard={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();

    const onSelectCard = vi.fn();
    rerender(
      <SellSignalsPanel
        signals={[
          {
            cardId: "card-1",
            name: "Black Lotus",
            setName: "Alpha",
            marketValueCents: 500000,
            totalGainCents: 400000,
            reasons: ["5.0× cost basis"],
          },
        ]}
        onSelectCard={onSelectCard}
      />
    );

    expect(screen.getByText(/Sell Signals/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Black Lotus"));
    expect(onSelectCard).toHaveBeenCalledWith("card-1");
  });
});
