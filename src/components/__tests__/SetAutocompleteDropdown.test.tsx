import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogSetRow } from "@/db/schema";
import { SetAutocompleteDropdown } from "../catalog/SetAutocompleteDropdown";

const sampleSets: CatalogSetRow[] = [
  {
    id: "mtg:pfdn",
    category: "mtg",
    setCode: "pfdn",
    name: "Foundations Promos",
    brand: "Wizards of the Coast",
    eraOrSeries: "Foundations",
    setType: "promo",
    parentSetCode: "fdn",
    isDigitalOnly: false,
    releaseYear: 2024,
    cardCount: 15,
    installed: true,
    isCustom: false,
    sourceUrl: null,
    lastSyncedAt: 1000,
    updatedAt: 1000,
  },
];

describe("SetAutocompleteDropdown", () => {
  it("renders set badge, cached indicator, and fires onSelect on click", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(<SetAutocompleteDropdown sets={sampleSets} onSelect={onSelect} onClose={onClose} />);

    expect(screen.getByText("Foundations Promos")).toBeInTheDocument();
    expect(screen.getByText("Promo")).toBeInTheDocument();
    expect(screen.getByText(/Cached/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Foundations Promos/i }));
    expect(onSelect).toHaveBeenCalledWith(sampleSets[0]);
  });
});
