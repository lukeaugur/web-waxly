import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OverviewView } from "../OverviewView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/",
}));

const sampleCards = [
  {
    id: "1",
    userId: "test-user",
    collectionId: "col-1",
    category: "mtg" as const,
    name: "Black Lotus",
    setName: "Alpha",
    cardNumber: "232",
    year: 1993,
    condition: "MP" as const,
    status: "vaulted" as const,
    quantity: 1,
    costBasisCents: 100000,
    marketValueCents: 150000,
    priceLocked: false,
    lastPriceSyncAt: null,
    lastPriceSyncStatus: null,
    attributes: JSON.stringify({ finish: "nonfoil" }),
    imageUrl: null,
    gradeCompany: null,
    gradeValue: null,
    certNumber: null,
    buyThesis: null,
    notes: "",
    createdAt: 1,
    updatedAt: 1,
  },
];

describe("OverviewView", () => {
  it("renders navigation tabs, portfolio KPIs, and top value cards", () => {
    render(<OverviewView initialCards={sampleCards} collections={[]} />);

    expect(screen.getByRole("link", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Collection" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Binders & Vaults" })).toBeInTheDocument();
    expect(screen.getAllByText("$1,500.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Black Lotus").length).toBeGreaterThan(0);
    expect(screen.getByText("Portfolio Value History")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Net Walk-Away" }));
    expect(screen.getByText("Net Walk-Away Value")).toBeInTheDocument();
  });
});
