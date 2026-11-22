import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CardRow } from "@/db/schema";
import { SetCompletionPanel } from "../SetCompletionPanel";

const sampleCard: CardRow = {
  id: "c1",
  collectionId: null,
  category: "mtg",
  name: "Llanowar Elves",
  setName: "Foundations",
  cardNumber: "1",
  year: 2024,
  condition: "NM",
  quantity: 1,
  costBasisCents: 100,
  marketValueCents: 200,
  status: "vaulted",
  attributes: "{}",
  notes: "",
  priceLocked: false,
  lastPriceSyncAt: null,
  lastPriceSyncStatus: null,
  createdAt: 1000,
  updatedAt: 1000,
};

describe("SetCompletionPanel", () => {
  it("renders tracked master set completion and expands missing cards checklist", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(
      <SetCompletionPanel
        cards={[sampleCard]}
        initialMasterSets={[
          {
            id: "ms-1",
            category: "mtg",
            setName: "Foundations",
            targetCardCount: 2,
            checklist: [
              { number: "1", name: "Llanowar Elves", estimatedCents: 200 },
              { number: "2", name: "Day of Judgment", estimatedCents: 500 },
            ],
            updatedAt: 1000,
          },
        ]}
      />
    );

    expect(screen.getByText("Foundations")).toBeInTheDocument();
    expect(screen.getByText(/1 \/ 2 unique cards \(50%\)/)).toBeInTheDocument();
    expect(screen.getByText("$5.00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Missing Cards Checklist \(1\)/i }));
    expect(screen.getByText(/#2 Day of Judgment/)).toBeInTheDocument();
  });
});
