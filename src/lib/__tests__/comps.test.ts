import { describe, expect, it } from "vitest";
import { buildCardCompQuery, getEbaySoldUrl } from "../comps";

describe("sold comps helpers", () => {
  it("builds a detailed sports card comp query with parallel, RC, and grade", () => {
    const query = buildCardCompQuery({
      category: "football",
      name: "Patrick Mahomes",
      setName: "Panini Donruss Optic",
      cardNumber: "177",
      year: 2017,
      attributes: JSON.stringify({
        parallel: "Holo",
        isRookie: true,
        gradeCompany: "PSA",
        gradeValue: "9",
      }),
    });

    expect(query).toBe("2017 Panini Donruss Optic Patrick Mahomes #177 Holo RC PSA 9");
  });

  it("includes subset, variation, and serialNumber in sports comp queries", () => {
    const query = buildCardCompQuery({
      category: "basketball",
      name: "Anthony Edwards",
      setName: "Panini Prizm",
      cardNumber: "258",
      year: 2020,
      attributes: {
        subset: "Sensational",
        variation: "Photo Variation",
        parallel: "Silver",
        serialNumber: "50",
      },
    });

    expect(query).toBe(
      "2020 Panini Prizm Anthony Edwards #258 Sensational Photo Variation Silver /50"
    );
  });

  it("builds an MTG comp query including foil finish when applicable", () => {
    const query = buildCardCompQuery({
      category: "mtg",
      name: "Sheoldred, the Apocalypse",
      setName: "Dominaria United",
      cardNumber: "107",
      year: 2022,
      attributes: { finish: "foil" },
    });

    expect(query).toBe("2022 Dominaria United Sheoldred, the Apocalypse #107 foil");
  });

  it("formats a valid eBay Sold & Completed search URL", () => {
    const url = getEbaySoldUrl("2018 Topps Update Shohei Ohtani PSA 10");
    expect(url).toContain("https://www.ebay.com/sch/i.html?");
    expect(url).toContain("LH_Sold=1");
    expect(url).toContain("LH_Complete=1");
    expect(url).toContain("Shohei+Ohtani");
  });
});
