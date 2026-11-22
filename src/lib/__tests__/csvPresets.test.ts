import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import {
  deleteCsvMappingPreset,
  getCsvMappingPresets,
  saveCsvMappingPreset,
} from "../csvPresets";

describe("Saved CSV mapping presets", () => {
  it("saves, updates by name+direction, lists, and deletes presets in SQLite", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      expect(getCsvMappingPresets(db)).toEqual([]);

      const { preset: p1 } = saveCsvMappingPreset(db, {
        name: "TCGplayer",
        direction: "import",
        importMapping: [
          { sourceHeader: "Product Name", targetField: "name" },
          { sourceHeader: "Set", targetField: "set_name" },
        ],
      });

      const { preset: p2 } = saveCsvMappingPreset(db, {
        name: "eBay Export",
        direction: "export",
        exportColumns: [{ key: "name", header: "Title" }],
      });

      expect(getCsvMappingPresets(db, "import")).toHaveLength(1);
      expect(getCsvMappingPresets(db, "export")).toHaveLength(1);

      // Updating same name+direction preserves ID and updates mapping
      const { preset: updated } = saveCsvMappingPreset(db, {
        name: "tcgplayer",
        direction: "import",
        importMapping: [{ sourceHeader: "Card", targetField: "name" }],
      });
      expect(updated.id).toBe(p1.id);
      expect(getCsvMappingPresets(db, "import")[0].importMapping).toEqual([
        { sourceHeader: "Card", targetField: "name" },
      ]);

      const remaining = deleteCsvMappingPreset(db, p2.id);
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe(p1.id);
    } finally {
      sqlite.close();
    }
  });
});
