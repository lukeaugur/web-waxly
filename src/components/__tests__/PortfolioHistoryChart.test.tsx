import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PortfolioHistoryPoint } from "@/lib/portfolioHistory";
import { PortfolioHistoryChart } from "../PortfolioHistoryChart";

const sampleHistory: PortfolioHistoryPoint[] = [
  {
    date: "2026-08-01",
    timestamp: Date.parse("2026-08-01T00:00:00.000Z"),
    marketValueCents: 10000,
    costBasisCents: 8000,
    cardCount: 2,
  },
  {
    date: "2026-11-10",
    timestamp: Date.parse("2026-11-10T00:00:00.000Z"),
    marketValueCents: 12000,
    costBasisCents: 8000,
    cardCount: 2,
  },
  {
    date: "2026-11-18",
    timestamp: Date.parse("2026-11-18T00:00:00.000Z"),
    marketValueCents: 15000,
    costBasisCents: 8000,
    cardCount: 2,
  },
];

describe("PortfolioHistoryChart", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders empty state when history is empty", () => {
    render(<PortfolioHistoryChart history={[]} />);
    expect(screen.getByText(/No valuation history yet/i)).toBeInTheDocument();
  });

  it("renders single-point message when only one snapshot exists", () => {
    render(<PortfolioHistoryChart history={[sampleHistory[2]]} />);
    expect(screen.getByText(/1 snapshot recorded/i)).toBeInTheDocument();
    expect(screen.getAllByText("$150.00").length).toBeGreaterThan(0);
  });

  it("renders SVG chart, period delta, and updates when switching timeframe", () => {
    render(<PortfolioHistoryChart history={sampleHistory} />);

    expect(
      screen.getByRole("img", { name: /Portfolio market value over time/i })
    ).toBeInTheDocument();

    // Default is 30D (Nov 10 -> Nov 18: +$30.00 (+25%))
    expect(screen.getByText(/\+\$30\.00/)).toBeInTheDocument();

    // Switch to All (Aug 1 -> Nov 18: +$50.00 (+50%))
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByText(/\+\$50\.00/)).toBeInTheDocument();
  });
});
