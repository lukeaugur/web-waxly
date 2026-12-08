import { describe, expect, it } from "vitest";
import { computeTreemapLayout, getTreemapTileClasses } from "../treemap";

describe("treemap layout", () => {
  it("partitions positive items into non-overlapping percentage rects covering 100x100", () => {
    const rects = computeTreemapLayout([
      { id: "a", label: "Black Lotus", valueCents: 60000, changePercent: 12.5 },
      { id: "b", label: "Charizard", valueCents: 30000, changePercent: -4.2 },
      { id: "c", label: "Ohtani", valueCents: 10000, changePercent: 0 },
      { id: "zero", label: "Zero", valueCents: 0, changePercent: null },
    ]);

    expect(rects).toHaveLength(3);
    const totalArea = rects.reduce((sum, r) => sum + r.width * r.height, 0);
    expect(totalArea).toBeCloseTo(10000, 4);
    expect(rects[0].sharePercent).toBe(60);
    expect(rects[1].sharePercent).toBe(30);
    expect(rects[2].sharePercent).toBe(10);
  });

  it("maps positive, negative, and neutral change percentages to semantic classes", () => {
    expect(getTreemapTileClasses(15)).toContain("emerald");
    expect(getTreemapTileClasses(-15)).toContain("rose");
    expect(getTreemapTileClasses(0)).toContain("bg-card");
    expect(getTreemapTileClasses(null)).toContain("bg-muted/40");
  });
});
