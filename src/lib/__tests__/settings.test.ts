import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import {
  getEffectiveSetting,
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
      expect(initial.gemini_api_key.configured).toBe(false);
      expect(initial.searxng_url).toBe("");
      expect(initial.auto_price_snapshot).toBe("true");

      const updated = upsertSettings(db, {
        gemini_api_key: "gem_super_secret_9876",
        searxng_url: "http://localhost:8080",
        auto_price_snapshot: "false",
      });

      expect(updated.gemini_api_key.configured).toBe(true);
      expect(updated.gemini_api_key.masked).toBe("gem_••••9876");
      expect(updated.gemini_api_key.source).toBe("db");
      expect(updated.searxng_url).toBe("http://localhost:8080");
      expect(updated.auto_price_snapshot).toBe("false");

      expect(getEffectiveSetting(db, "gemini_api_key")).toEqual({
        value: "gem_super_secret_9876",
        source: "db",
      });

      const cleared = upsertSettings(db, { gemini_api_key: "" });
      expect(cleared.gemini_api_key.configured).toBe(false);
      expect(cleared.gemini_api_key.masked).toBe("");
    } finally {
      sqlite.close();
    }
  });
});
