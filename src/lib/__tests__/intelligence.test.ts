import { describe, expect, it } from "vitest";
import {
  calculateLiquidityScore,
  calculateNetProceedsCents,
  evaluateCardRisk,
} from "../intelligence";

describe("Phase 13: Collector Intelligence", () => {
  it("calculates net walk-away proceeds after fees and shipping, clamped at zero", () => {
    // $100.00 * 2 = $200.00 gross; 13.25% fee ($26.50) + $1.50 shipping = $172.00
    expect(
      calculateNetProceedsCents(10000, 2, {
        feeRatePercent: 13.25,
        shippingPerCardCents: 150,
      })
    ).toBe(17200);

    // Low-value card ($0.50) doesn't go negative after $1.50 shipping
    expect(
      calculateNetProceedsCents(50, 1, {
        feeRatePercent: 13.25,
        shippingPerCardCents: 150,
      })
    ).toBe(0);
  });

  it("evaluates reprint risk for modern TCG staples and season windows for sports", () => {
    const nowNov = Date.parse("2026-11-19T12:00:00Z"); // Nov: NBA & NFL in-season, MLB off-season

    const mtgAlert = evaluateCardRisk(
      { category: "mtg", year: 2022, condition: "NM", marketValueCents: 7500 },
      nowNov
    );
    expect(mtgAlert?.label).toBe("Reprint Risk");

    const nflAlert = evaluateCardRisk(
      { category: "football", year: 2020, condition: "GRADED", marketValueCents: 20000 },
      nowNov
    );
    expect(nflAlert?.label).toBe("In Season");

    const mlbAlert = evaluateCardRisk(
      { category: "baseball", year: 2018, condition: "NM", marketValueCents: 5000 },
      nowNov
    );
    expect(mlbAlert?.label).toBe("Off-Season");
  });

  it("scores liquidity from sold comp velocity", () => {
    const now = Date.parse("2026-11-19T12:00:00Z");
    const recent = new Date(now - 3 * 86_400_000).toISOString();
    const old = new Date(now - 60 * 86_400_000).toISOString();

    expect(
      calculateLiquidityScore(
        [
          { soldAt: recent },
          { soldAt: recent },
          { soldAt: recent },
          { soldAt: recent },
          { soldAt: recent },
        ],
        now
      ).tier
    ).toBe("liquid");

    expect(
      calculateLiquidityScore([{ soldAt: recent }, { soldAt: recent }, { soldAt: old }], now).tier
    ).toBe("moderate");

    expect(calculateLiquidityScore([{ soldAt: old }], now).tier).toBe("illiquid");
  });
});
