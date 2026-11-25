import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TheCardApiLookupPanel } from "../TheCardApiLookupPanel";

describe("TheCardApiLookupPanel", () => {
  it("renders missing-key error link and applies median from comp results", () => {
    const onApplyMedian = vi.fn();
    const { rerender } = render(
      <TheCardApiLookupPanel
        priceLookupError={{ message: "API key missing", missingKey: true }}
        priceResult={null}
        onCloseModal={vi.fn()}
        onApplyMedian={onApplyMedian}
      />
    );

    expect(screen.getByText("API key missing")).toBeInTheDocument();
    expect(screen.getByText("Open Configuration →")).toHaveAttribute("href", "/settings");

    rerender(
      <TheCardApiLookupPanel
        priceLookupError={null}
        priceResult={{
          query: "Charizard",
          platform: "all",
          rateLimitRemaining: null,
          summary: {
            sampleCount: 4,
            medianCents: 3500,
            lowCents: 3000,
            highCents: 4000,
            averageCents: 3500,
            confidence: "tight",
            outliersRemoved: 1,
          },
          sales: [],
          liquidity: { tier: "liquid", label: "Liquid", salesLast30Days: 6, detail: "High demand" },
          arbitrage: {
            ebayMedianCents: 3600,
            tcgplayerMedianCents: 3300,
            ebayNetCents: 3100,
            tcgplayerNetCents: 2900,
            recommendedPlatform: "ebay",
            advantagePercent: 7,
          },
        }}
        onCloseModal={vi.fn()}
        onApplyMedian={onApplyMedian}
      />
    );

    expect(screen.getByText(/Confidence: tight/i)).toBeInTheDocument();
    expect(screen.getByText(/1 outlier\(s\) filtered/i)).toBeInTheDocument();
    expect(screen.getByText(/Liquidity: Liquid/i)).toBeInTheDocument();
    expect(screen.getByText(/Best net: EBAY \(\+7%\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Apply Median \(\$35\.00\)/));
    expect(onApplyMedian).toHaveBeenCalledWith("35.00");
  });
});
