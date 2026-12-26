import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { catalogCards, catalogSets } from "@/db/schema";
import { searchCatalogCards } from "../catalog/queries";
import { decodeImageDataUrl, preprocessCardImageForOcr } from "../ocrPreprocess";
import { parseOcrTextToCardDraft, parseSlabBarcode } from "../scanner";

async function renderCardFixturePng(opts: {
  title: string;
  bodyLines: string[];
  footer: string;
  width?: number;
  height?: number;
}): Promise<Buffer> {
  const width = opts.width ?? 500;
  const height = opts.height ?? 700;
  const bodySvg = opts.bodyLines
    .map(
      (line, i) =>
        `<text x="40" y="${260 + i * 44}" font-family="Arial, sans-serif" font-size="28" fill="#111111">${line}</text>`
    )
    .join("");

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#ffffff" />
      <rect x="16" y="16" width="${width - 32}" height="${height - 32}" fill="none" stroke="#111111" stroke-width="4" />
      <text x="40" y="76" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#000000">${opts.title}</text>
      ${bodySvg}
      <text x="40" y="${height - 48}" font-family="Arial, sans-serif" font-size="26" font-weight="bold" fill="#000000">${opts.footer}</text>
    </svg>
  `;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe("Scanner image preprocessing & catalog matching pipeline", () => {
  it("normalizes and crops titleZone (top 24%) and numberZone (bottom 22%) from card fixtures", async () => {
    const mtgPng = await renderCardFixturePng({
      title: "Sheoldred, the Apocalypse",
      bodyLines: ["2BB", "Legendary Creature - Phyrexian Praetor"],
      footer: "#107 Dominaria United",
    });

    const zones = await preprocessCardImageForOcr(mtgPng);
    expect(zones.fullNormalized.startsWith("data:image/png;base64,")).toBe(true);
    expect(zones.titleZone.startsWith("data:image/png;base64,")).toBe(true);
    expect(zones.numberZone.startsWith("data:image/png;base64,")).toBe(true);

    const fullMeta = await sharp(decodeImageDataUrl(zones.fullNormalized)).metadata();
    const titleMeta = await sharp(decodeImageDataUrl(zones.titleZone)).metadata();
    const numberMeta = await sharp(decodeImageDataUrl(zones.numberZone)).metadata();

    expect(fullMeta.width).toBe(1000);
    expect(fullMeta.height).toBe(1400);
    // Title zone is 2x upscaled (92% inset = 920px wide) + 32px quiet white border
    expect(titleMeta.width).toBe(952);
    expect(titleMeta.height).toBe(Math.round(700 * 0.16) * 2 + 32);
    // Number zone is 2x upscaled (1000px wide) + 32px quiet white border
    expect(numberMeta.width).toBe(1032);
    expect(numberMeta.height).toBe(Math.round(700 * 0.2) * 2 + 32);
  });

  it("matches parsed OCR drafts against the local SQLite card catalog", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      const now = Date.now();
      db.insert(catalogSets)
        .values({
          id: "mtg:dmu",
          category: "mtg",
          setCode: "dmu",
          name: "Dominaria United",
          releaseYear: 2022,
          cardCount: 1,
          installed: true,
          isCustom: false,
          lastSyncedAt: now,
          updatedAt: now,
        })
        .run();

      db.insert(catalogCards)
        .values({
          id: "dmu-107",
          setId: "mtg:dmu",
          category: "mtg",
          name: "Sheoldred, the Apocalypse",
          cardNumber: "107",
          year: 2022,
          rarity: "mythic",
          finishOptions: "[]",
          imageUrl: null,
          marketValueCents: 7800,
          externalId: "ext-107",
        })
        .run();

      const draft = parseOcrTextToCardDraft(
        "Sheoldred, the Apocalypse\n2BB\n#107 Dominaria United",
        "mtg"
      );
      expect(draft.name).toBe("Sheoldred, the Apocalypse");
      expect(draft.cardNumber).toBe("107");

      const matches = searchCatalogCards(db, {
        query: draft.name,
        category: "mtg",
        limit: 5,
      });
      expect(matches).toHaveLength(1);
      expect(matches[0].name).toBe("Sheoldred, the Apocalypse");
      expect(matches[0].marketValueCents).toBe(7800);
    } finally {
      sqlite.close();
    }
  });

  it("parses PSA, BGS, and CGC slab URLs and numeric barcodes", () => {
    expect(parseSlabBarcode("https://www.psacard.com/cert/84920144")).toEqual({
      certNumber: "84920144",
      company: "PSA",
    });
    expect(parseSlabBarcode("https://www.cgccards.com/certlookup/4123456001")).toEqual({
      certNumber: "4123456001",
      company: "CGC",
    });
    expect(parseSlabBarcode("https://www.beckett.com/grading/card-lookup?item_id=12345678")).toEqual({
      certNumber: "12345678",
      company: "BGS",
    });
  });
});
