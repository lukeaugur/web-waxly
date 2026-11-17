import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CollectionView } from "../CollectionView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/collection",
}));

const sampleCards = [
  {
    id: "1",
    collectionId: "col-1",
    category: "mtg" as const,
    name: "Black Lotus",
    setName: "Alpha",
    cardNumber: "232",
    year: 1993,
    condition: "MP" as const,
    quantity: 1,
    costBasisCents: 100000,
    marketValueCents: 150000,
    attributes: JSON.stringify({ finish: "nonfoil" }),
    notes: "",
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "2",
    collectionId: null,
    category: "baseball" as const,
    name: "Shohei Ohtani",
    setName: "Topps Update",
    cardNumber: "US1",
    year: 2018,
    condition: "GRADED" as const,
    quantity: 2,
    costBasisCents: 10000,
    marketValueCents: 20000,
    attributes: JSON.stringify({ player: "Shohei Ohtani", isRookie: true }),
    notes: "",
    createdAt: 2,
    updatedAt: 2,
  },
];

const sampleCollections = [
  {
    id: "col-1",
    name: "Main Binder",
    type: "binder" as const,
    description: "",
    createdAt: 1,
  },
];

describe("CollectionView", () => {
  it("filters by category, binder, condition, and search", () => {
    render(<CollectionView initialCards={sampleCards} collections={sampleCollections} />);

    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.getByText("Shohei Ohtani")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "MTG" }));
    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.queryByText("Shohei Ohtani")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.change(screen.getByLabelText("Filter by binder"), {
      target: { value: "unassigned" },
    });
    expect(screen.queryByText("Black Lotus")).not.toBeInTheDocument();
    expect(screen.getByText("Shohei Ohtani")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter by binder"), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByLabelText("Filter by condition"), {
      target: { value: "MP" },
    });
    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.queryByText("Shohei Ohtani")).not.toBeInTheDocument();
  });
});
