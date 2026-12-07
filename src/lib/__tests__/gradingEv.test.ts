import { describe, expect, it } from "vitest";
import {
  calculateGradingEv,
  estimateGradeValuesFromRaw,
  suggestGemRateFromCard,
} from "../gradingEv";

describe("gradingEv", () => {
  it("computes positive EV, break-even gem rate, and grade verdict when PSA 10 upside outweighs fees", () => {
    const result = calculateGradingEv({
      rawValueCents: 4000,
      psa9ValueCents: 6500,
      psa10ValueCents: 22000,
      gradingFeeCents: 2500,
      shippingInsuranceCents: 1500,
      gemRatePercent: 50,
    });

    expect(result.totalGradingCostCents).toBe(4000);
    expect(result.netPsa9Cents).toBe(2500);
    expect(result.netPsa10Cents).toBe(18000);
    expect(result.expectedGradedValueCents).toBe(10250);
    expect(result.expectedGainCents).toBe(6250);
    expect(result.breakEvenGemRatePercent).toBe(9.7);
    expect(result.verdict).toBe("grade");
  });

  it("returns null break-even and keep_raw verdict when even PSA 10 loses to raw after fees", () => {
    const result = calculateGradingEv({
      rawValueCents: 3000,
      psa9ValueCents: 3500,
      psa10ValueCents: 6000,
      gradingFeeCents: 2500,
      shippingInsuranceCents: 1500,
      gemRatePercent: 50,
    });

    expect(result.netPsa10Cents).toBe(2000);
    expect(result.breakEvenGemRatePercent).toBeNull();
    expect(result.verdict).toBe("keep_raw");
  });

  it("returns 0% break-even when PSA 9 net already beats raw", () => {
    const result = calculateGradingEv({
      rawValueCents: 2000,
      psa9ValueCents: 7000,
      psa10ValueCents: 15000,
      gradingFeeCents: 2500,
      shippingInsuranceCents: 1500,
      gemRatePercent: 25,
    });

    expect(result.breakEvenGemRatePercent).toBe(0);
    expect(result.verdict).toBe("grade");
  });

  it("estimates baseline grade values and suggests gem rate from condition or Vision AI hints", () => {
    expect(estimateGradeValuesFromRaw(1000, "basketball")).toEqual({
      psa9ValueCents: 1600,
      psa10ValueCents: 3800,
    });
    expect(estimateGradeValuesFromRaw(1000, "mtg")).toEqual({
      psa9ValueCents: 1400,
      psa10ValueCents: 3000,
    });
    expect(suggestGemRateFromCard({ condition: "NM" })).toBe(45);
    expect(suggestGemRateFromCard({ condition: "LP" })).toBe(15);
    expect(
      suggestGemRateFromCard({
        condition: "NM",
        preGrade: { estimatedGrade: "PSA 10" },
      })
    ).toBe(65);
  });
});
