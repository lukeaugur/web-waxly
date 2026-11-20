import { describe, expect, it } from "vitest";
import { auditVaultHygiene, calculateCardMomentum } from "../hygiene";

describe("Phase 15: Vault Hygiene & Trend Momentum", () => {
  it("calculates rising, cooling, and flat card momentum from snapshots", () => {
    const now = Date.parse("2026-11-19T12:00:00Z");
    const d20 = now - 20 * 86_400_000;
    const d2 = now - 2 * 86_400_000;

    expect(
      calculateCardMomentum(
        [
          { marketValueCents: 1000, recordedAt: d20 },
          { marketValueCents: 1400, recordedAt: d2 },
        ],
        now
      )?.direction
    ).toBe("rising");

    expect(
      calculateCardMomentum(
        [
          { marketValueCents: 2000, recordedAt: d20 },
          { marketValueCents: 1400, recordedAt: d2 },
        ],
        now
      )?.direction
    ).toBe("cooling");

    expect(
      calculateCardMomentum(
        [
          { marketValueCents: 1000, recordedAt: d20 },
          { marketValueCents: 1020, recordedAt: d2 },
        ],
        now
      )?.direction
    ).toBe("flat");
  });

  it("audits zero cost basis, zero market value, and stale syncs", () => {
    const now = Date.parse("2026-11-19T12:00:00Z");
    const fresh = now - 2 * 86_400_000;
    const stale = now - 45 * 86_400_000;

    const report = auditVaultHygiene(
      [
        {
          id: "c1",
          name: "Missing Cost",
          costBasisCents: 0,
          marketValueCents: 2500,
          lastPriceSyncAt: fresh,
        },
        {
          id: "c2",
          name: "Missing Both & Stale",
          costBasisCents: 0,
          marketValueCents: 0,
          lastPriceSyncAt: stale,
        },
        {
          id: "c3",
          name: "Clean Card",
          costBasisCents: 1000,
          marketValueCents: 2000,
          lastPriceSyncAt: fresh,
        },
      ],
      now
    );

    expect(report.zeroCostCount).toBe(2);
    expect(report.zeroMarketCount).toBe(1);
    expect(report.staleSyncCount).toBe(1);
    expect(report.items).toHaveLength(2);
    expect(report.items[1].issues).toEqual(["zero_cost", "zero_market", "stale_sync"]);
  });
});
