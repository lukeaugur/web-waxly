import { describe, expect, it } from "vitest";
import { auditVaultHygiene, calculateCardMomentum } from "../hygiene";

describe("Vault hygiene & card momentum", () => {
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

  it("does not flag intentional pack pulls (costBasisSource='pulled') as missing cost basis", () => {
    const now = Date.now();
    const report = auditVaultHygiene(
      [
        {
          id: "c-pull",
          name: "Pack Pull Hit",
          costBasisCents: 0,
          costBasisSource: "pulled",
          marketValueCents: 4500,
          lastPriceSyncAt: now - 1000,
        },
      ],
      now
    );

    expect(report.zeroCostCount).toBe(0);
    expect(report.items).toHaveLength(0);
  });
});
