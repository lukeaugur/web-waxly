import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BindersView } from "../BindersView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/binders",
}));

describe("BindersView", () => {
  it("renders binder cards with card counts and totals", () => {
    render(
      <BindersView
        initialCollections={[
          {
            id: "col-1",
            userId: "test-user",
            name: "Main Binder",
            type: "binder",
            description: "MTG staples",
            createdAt: 1,
          },
        ]}
        cards={[
          {
            id: "c1",
            collectionId: "col-1",
            category: "mtg",
            name: "Sol Ring",
            setName: "Alpha",
            cardNumber: "270",
            year: 1993,
            condition: "LP",
            status: "vaulted",
            quantity: 2,
            costBasisCents: 1000,
            marketValueCents: 2500,
            priceLocked: false,
            lastPriceSyncAt: null,
            lastPriceSyncStatus: null,
            attributes: "{}",
            notes: "",
            createdAt: 1,
            updatedAt: 1,
          },
        ]}
      />
    );

    expect(screen.getByText("Main Binder")).toBeInTheDocument();
    expect(screen.getByText("2 cards")).toBeInTheDocument();
    expect(screen.getByText("$50.00")).toBeInTheDocument();
    expect(screen.getByText("Loose / Unassigned")).toBeInTheDocument();
  });
});
