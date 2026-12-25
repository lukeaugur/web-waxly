import { describe, expect, it } from "vitest";
import { buildCollectionNameMap, safeJsonParse, toUtcDateKey } from "../format";

describe("format helpers", () => {
  it("formats timestamps as UTC YYYY-MM-DD keys", () => {
    expect(toUtcDateKey(Date.UTC(2026, 11, 25, 23, 59, 59))).toBe("2026-12-25");
  });

  it("builds an id-to-name lookup map for collections", () => {
    expect(
      buildCollectionNameMap([
        { id: "c1", name: "Main Binder" },
        { id: "c2", name: "Slab Box" },
      ])
    ).toEqual({
      c1: "Main Binder",
      c2: "Slab Box",
    });
  });

  it("parses valid JSON and returns fallback on malformed input", () => {
    expect(safeJsonParse('{"ok":true}', { ok: false })).toEqual({ ok: true });
    expect(safeJsonParse("not-json", { ok: false })).toEqual({ ok: false });
    expect(safeJsonParse("", [] as string[])).toEqual([]);
  });
});
