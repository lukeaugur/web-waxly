import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import {
  getEffectiveSetting,
  getLiquidationFeeConfig,
  getPublicSettingsSnapshot,
  maskSecret,
  upsertSettings,
} from "../settings";

describe("settings helper", () => {
  it("masks secrets without leaking full values", () => {
    expect(maskSecret("")).toBe("");
    expect(maskSecret("short")).toBe("••••rt");
    expect(maskSecret("tca_1234567890abcdef")).toBe("tca_••••cdef");
  });

  it("saves, masks, and clears settings in SQLite", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      const initial = getPublicSettingsSnapshot(db);
      expect(initial.thecardapi_api_key.configured).toBe(false);
      expect(initial.thecardapi_platform).toBe("all");
      expect(initial.auto_price_snapshot).toBe("true");

      const updated = upsertSettings(db, {
        thecardapi_api_key: "tca_super_secret_9876",
        thecardapi_platform: "ebay",
        auto_price_snapshot: "false",
      });

      expect(updated.thecardapi_api_key.configured).toBe(true);
      expect(updated.thecardapi_api_key.masked).toBe("tca_••••9876");
      expect(updated.thecardapi_api_key.source).toBe("db");
      expect(updated.thecardapi_platform).toBe("ebay");
      expect(updated.auto_price_snapshot).toBe("false");

      expect(getEffectiveSetting(db, "thecardapi_api_key")).toEqual({
        value: "tca_super_secret_9876",
        source: "db",
      });

      const cleared = upsertSettings(db, { thecardapi_api_key: "" });
      expect(cleared.thecardapi_api_key.configured).toBe(false);
      expect(cleared.thecardapi_api_key.masked).toBe("");

      expect(getLiquidationFeeConfig(db)).toEqual({
        feeRatePercent: 13.25,
        shippingPerCardCents: 150,
      });
      upsertSettings(db, {
        liquidation_fee_percent: "10.5",
        liquidation_shipping_cents: "250",
      });
      expect(getLiquidationFeeConfig(db)).toEqual({
        feeRatePercent: 10.5,
        shippingPerCardCents: 250,
      });
    } finally {
      sqlite.close();
    }
  });
});
