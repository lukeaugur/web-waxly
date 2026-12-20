import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { CardRow, SaleRow } from "@/db/schema";
import { ReportsView } from "../ReportsView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/reports",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const sampleCard: CardRow = {
  id: "card-1",
  userId: "user-1",
  collectionId: "col-1",
  category: "pokemon",
  name: "Umbreon VMAX",
  setName: "Evolving Skies",
  cardNumber: "215",
  year: 2021,
  condition: "GRADED",
  status: "vaulted",
  quantity: 1,
  costBasisCents: 40000,
  costBasisSource: "manual",
  marketValueCents: 90000,
  listedPriceCents: 0,
  priceLocked: false,
  priceConfidence: "high",
  priceSampleCount: 5,
  athCents: 90000,
  prev30dCents: 85000,
  lastPriceSyncAt: null,
  lastPriceSyncStatus: "updated",
  attributes: JSON.stringify({ gradeCompany: "PSA", gradeValue: "10", certNumber: "12345678" }),
  gradeCompany: "PSA",
  gradeValue: "10",
  certNumber: "12345678",
  buyThesis: null,
  imageUrl: null,
  notes: "",
  createdAt: Date.parse("2026-06-01T12:00:00Z"),
  updatedAt: Date.parse("2026-06-01T12:00:00Z"),
};

const sampleSale: SaleRow = {
  id: "sale-1",
  userId: "user-1",
  cardId: "card-2",
  cardName: "Charizard ex",
  category: "pokemon",
  setName: "151",
  quantity: 1,
  costBasisCents: 10000,
  salePriceCents: 20000,
  feesCents: 2000,
  shippingCents: 500,
  platform: "eBay",
  buyThesis: "",
  notes: "",
  soldAt: Date.parse("2026-10-01T12:00:00Z"),
};

describe("ReportsView", () => {
  it("renders Cash Flow & Tax summary and switches to Insurance Report", () => {
    render(
      <ReportsView
        cards={[sampleCard]}
        sales={[sampleSale]}
        collectionNamesById={{ "col-1": "PSA Vault" }}
      />
    );

    expect(screen.getByText("Charizard ex")).toBeInTheDocument();
    expect(screen.getAllByText("+$75.00").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: /Insurance Report/i }));
    expect(screen.getByText("Umbreon VMAX")).toBeInTheDocument();
    expect(screen.getByText("12345678")).toBeInTheDocument();
    expect(screen.getByText("PSA Vault")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /ROI Scorecard/i }));
    expect(screen.getByText("By Game / Sport")).toBeInTheDocument();
    expect(screen.getByText("By Buy Thesis")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Duplicates/i }));
    expect(screen.getByText(/duplicate card group/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Vault Health/i }));
    expect(screen.getByRole("button", { name: /Missing Art/i })).toBeInTheDocument();
  });
});
