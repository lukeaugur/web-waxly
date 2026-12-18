import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TransactionsView } from "../TransactionsView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/transactions",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("TransactionsView", () => {
  it("renders summary KPIs, unified activity, and switches between Sales and Purchases tabs", () => {
    render(
      <TransactionsView
        initialSales={[
          {
            id: "sale-1",
            userId: "user-1",
            cardId: "card-1",
            category: "mtg",
            cardName: "Black Lotus",
            setName: "Alpha",
            quantity: 1,
            costBasisCents: 100000,
            salePriceCents: 150000,
            feesCents: 0,
            shippingCents: 0,
            platform: "eBay",
            buyThesis: "",
            notes: "",
            soldAt: 1730000000000,
          },
        ]}
        initialSalesSummary={{
          totalSalesCount: 1,
          totalQuantitySold: 1,
          totalProceedsCents: 150000,
          totalFeesCents: 0,
          totalShippingCents: 0,
          netProceedsCents: 150000,
          totalCostBasisCents: 100000,
          realizedGainLossCents: 50000,
        }}
        purchases={[
          {
            id: "card-2",
            name: "Pikachu ex",
            setName: "Surging Sparks",
            category: "pokemon",
            status: "vaulted",
            quantity: 2,
            costBasisCents: 5000,
            marketValueCents: 7500,
            createdAt: 1729000000000,
          },
        ]}
        totalPurchasedCostCents={110000}
        totalPurchasedQty={3}
      />
    );

    expect(screen.getByText("$1,100.00")).toBeInTheDocument();
    expect(screen.getAllByText("$1,500.00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("+$500.00").length).toBeGreaterThanOrEqual(1);

    // All Activity shows both
    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.getByText("Pikachu ex")).toBeInTheDocument();

    // Purchased card still links to Collection; sold card opens in-page drawer
    expect(screen.getByRole("link", { name: "Pikachu ex" })).toHaveAttribute(
      "href",
      "/collection?cardId=card-2"
    );
    expect(screen.queryByRole("link", { name: "Black Lotus" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Black Lotus" }));
    expect(screen.getByText("Sale Receipt")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo Sale" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close sold card details" }));

    // Switch to Sales tab
    fireEvent.click(screen.getByRole("tab", { name: /Sales \(1\)/i }));
    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.queryByText("Pikachu ex")).not.toBeInTheDocument();

    // Switch to Purchases tab
    fireEvent.click(screen.getByRole("tab", { name: /Purchases \(1\)/i }));
    expect(screen.getByText("Pikachu ex")).toBeInTheDocument();
    expect(screen.queryByText("Black Lotus")).not.toBeInTheDocument();
  });
});
