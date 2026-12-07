import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GradingEvCalculator } from "../cards/GradingEvCalculator";

describe("GradingEvCalculator", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calculates EV live when inputs or fee presets change and fetches PSA 9/10 comps", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          rawCents: 4000,
          psa9Cents: 7000,
          psa9Estimated: false,
          psa9Source: "130point",
          psa10Cents: 24000,
          psa10Estimated: false,
          psa10Source: "130point",
        }),
        { status: 200 }
      )
    );

    render(
      <GradingEvCalculator
        cardId="card-1"
        cardName="Shohei Ohtani"
        setName="Topps Update"
        cardNumber="US1"
        year={2018}
        category="baseball"
        condition="NM"
        rawMarketValueCents={4000}
        attributes={{}}
      />
    );

    expect(screen.getByText(/Should I Grade This\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Verdict:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "PSA Bulk ($19)" }));
    expect((screen.getByLabelText("Grading Fee ($)") as HTMLInputElement).value).toBe("19.00");

    fireEvent.click(screen.getByRole("button", { name: /Fetch PSA 9\/10 Comps/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith("/api/cards/card-1/grading-ev");
      expect((screen.getByLabelText("PSA 10 ($)") as HTMLInputElement).value).toBe("240.00");
    });
  });
});
