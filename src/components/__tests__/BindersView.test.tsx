import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BindersView } from "../BindersView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/binders",
}));

describe("BindersView", () => {
  it("renders summary KPIs, dense table view, filters, and grid toggle", () => {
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
          {
            id: "col-2",
            userId: "test-user",
            name: "5000ct Box #1",
            type: "box",
            description: "Bulk commons",
            createdAt: 2,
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

    expect(screen.getByText("Total Locations")).toBeInTheDocument();
    expect(screen.getByText("Loose / Unassigned")).toBeInTheDocument();
    expect(screen.getByText("Main Binder")).toBeInTheDocument();
    expect(screen.getByText("5000ct Box #1")).toBeInTheDocument();
    expect(screen.getAllByText("$50.00").length).toBeGreaterThanOrEqual(1);

    // Filter by type: Boxes
    fireEvent.click(screen.getByRole("button", { name: "Boxes" }));
    expect(screen.getByText("5000ct Box #1")).toBeInTheDocument();
    expect(screen.queryByText("Main Binder")).not.toBeInTheDocument();

    // Reset filter and search
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.change(screen.getByLabelText("Filter binders and boxes"), {
      target: { value: "Main" },
    });
    expect(screen.getByText("Main Binder")).toBeInTheDocument();
    expect(screen.queryByText("5000ct Box #1")).not.toBeInTheDocument();

    // Toggle to Grid view
    fireEvent.click(screen.getByRole("button", { name: "Grid view" }));
    expect(screen.getByRole("button", { name: "Grid view" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });
});
