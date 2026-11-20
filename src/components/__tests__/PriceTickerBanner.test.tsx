import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PriceTickerBanner } from "../PriceTickerBanner";

describe("PriceTickerBanner", () => {
  it("renders scrolling ticker items when price changes exist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            items: [
              {
                cardId: "c1",
                name: "Sheoldred",
                currentCents: 8500,
                deltaCents: 1000,
                deltaPercent: 13.3,
                recordedAt: 2000,
              },
            ],
          }),
          { status: 200 }
        )
      )
    );

    render(<PriceTickerBanner />);

    await waitFor(() => {
      expect(screen.getByLabelText("Vault price ticker")).toBeInTheDocument();
      expect(screen.getAllByText("Sheoldred").length).toBeGreaterThan(0);
      expect(screen.getAllByText(/\+\$10\.00/).length).toBeGreaterThan(0);
    });

    vi.unstubAllGlobals();
  });
});
