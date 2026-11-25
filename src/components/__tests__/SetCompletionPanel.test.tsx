import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SetCompletionPanel } from "../SetCompletionPanel";

describe("SetCompletionPanel", () => {
  it("renders missing card actions (Vault, Want, eBay Comps) and opens pre-filled AddEditCardModal", () => {
    render(
      <SetCompletionPanel
        initialMasterSets={[
          {
            id: "ms-1",
            category: "mtg",
            setName: "Foundations",
            targetCardCount: 2,
            checklist: [
              { number: "1", name: "Llanowar Elves", estimatedCents: 200 },
              { number: "2", name: "Day of Judgment", estimatedCents: 550 },
            ],
            updatedAt: 1000,
          },
        ]}
        cards={[
          {
            category: "mtg",
            setName: "Foundations",
            cardNumber: "1",
            name: "Llanowar Elves",
            quantity: 1,
            marketValueCents: 200,
            costBasisCents: 100,
            status: "vaulted",
          },
        ]}
        collections={[]}
        onCardAdded={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText(/Missing Cards Checklist/i));

    expect(screen.getByText("#2 Day of Judgment")).toBeInTheDocument();
    const compsLink = screen.getByTitle("Check eBay sold comps for Day of Judgment");
    expect(compsLink).toHaveAttribute("href", expect.stringContaining("ebay.com/sch/i.html"));
    expect(compsLink).toHaveAttribute("href", expect.stringContaining("Day+of+Judgment"));

    fireEvent.click(screen.getByTitle("Add Day of Judgment to Want List"));
    expect(screen.getByDisplayValue("Day of Judgment")).toBeInTheDocument();
    expect(screen.getByDisplayValue("5.50")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Want List")).toBeInTheDocument();
  });
});
