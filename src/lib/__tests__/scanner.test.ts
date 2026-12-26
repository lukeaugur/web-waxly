import { describe, expect, it } from "vitest";
import {
  extractOcrCandidateQueries,
  parseOcrTextToCardDraft,
  parseSlabBarcode,
} from "../scanner";

describe("scanner helpers", () => {
  it("extracts year, grade, card number, rookie flag, and player from sports slab OCR", () => {
    const ocr = `
      PSA GEM MT 10
      2018 TOPPS UPDATE
      SHOHEI OHTANI
      #US1 RC
    `;

    const draft = parseOcrTextToCardDraft(ocr, "baseball");
    expect(draft.category).toBe("baseball");
    expect(draft.condition).toBe("GRADED");
    expect(draft.gradeCompany).toBe("PSA");
    expect(draft.gradeValue).toBe("10");
    expect(draft.year).toBe(2018);
    expect(draft.cardNumber).toBe("US1");
    expect(draft.isRookie).toBe(true);
    expect(draft.name).toBe("SHOHEI OHTANI");
  });

  it("extracts cleaned multi-line OCR candidate queries and strips stray 1-char speckles", () => {
    const queries = extractOcrCandidateQueries(
      "PSA GEM MT 10\nPolluted j Delta\nLand\nThoughtseize\nWizards of the Coast",
      "Polluted j Delta",
      4
    );
    expect(queries[0]).toBe("Polluted Delta");
    expect(queries).toContain("Thoughtseize");
    expect(queries.some((q) => /wizards/i.test(q))).toBe(false);
    expect(queries.some((q) => /psa gem/i.test(q))).toBe(false);
  });

  it("extracts MTG card name cleanly", () => {
    const ocr = `
      Sheoldred, the Apocalypse
      2BB
      Legendary Creature — Phyrexian Praetor
    `;
    const draft = parseOcrTextToCardDraft(ocr, "mtg");
    expect(draft.category).toBe("mtg");
    expect(draft.condition).toBe("NM");
    expect(draft.name).toBe("Sheoldred, the Apocalypse");
  });

  it("validates numeric slab barcodes", () => {
    expect(parseSlabBarcode("84920144")).toEqual({ certNumber: "84920144" });
    expect(parseSlabBarcode("not-a-cert")).toBeNull();
  });

  it("extracts Pokemon card name and TCG collector number despite holo border noise", () => {
    const ocr = `
      ge ee TE Ee Rees TT BE
      BASIC Pikachu Fe 0] 4
      NO. 0025 Mouse Pokemon HT: 1'4" WT: 13.2 lbs.
      PAL EN 062/193
      2023 Pokemon / Nintendo / Creatures / GAME FREAK
    `;
    const draft = parseOcrTextToCardDraft(ocr, "pokemon");
    expect(draft.category).toBe("pokemon");
    expect(draft.name).toBe("Pikachu");
    expect(draft.cardNumber).toBe("062");
    expect(draft.player).toBeUndefined();
  });

  it("extracts sports player name cleanly and strips position codes", () => {
    const griffey = parseOcrTextToCardDraft("FI\nOF KEN GRIFFEY, JR. 30", "baseball");
    expect(griffey.name).toBe("KEN GRIFFEY, JR.");
    expect(griffey.player).toBe("KEN GRIFFEY, JR.");

    const irving = parseOcrTextToCardDraft("ROOKIE TICKET\ni BUCKY IRVING |", "football");
    expect(irving.name).toBe("BUCKY IRVING");
    expect(irving.isRookie).toBe(true);
  });
});
