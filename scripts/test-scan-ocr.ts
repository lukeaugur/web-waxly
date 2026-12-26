import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { decodeImageDataUrl, preprocessCardImageForOcr } from "../src/lib/ocrPreprocess";
import { parseOcrTextToCardDraft } from "../src/lib/scanner";
import type { CardCategory } from "../src/lib/validation";

interface CardFixture {
  label: string;
  category: CardCategory;
  title: string;
  bodyLines: string[];
  footer: string;
  expectedNameSubstr: string;
  expectedNumber?: string;
  expectedGrade?: string;
}

const FIXTURES: CardFixture[] = [
  {
    label: "MTG Raw Card",
    category: "mtg",
    title: "Sheoldred, the Apocalypse",
    bodyLines: ["Legendary Creature", "Phyrexian Praetor"],
    footer: "#107 Dominaria United",
    expectedNameSubstr: "Sheoldred",
    expectedNumber: "107",
  },
  {
    label: "Pokemon Raw Card",
    category: "pokemon",
    title: "Umbreon VMAX",
    bodyLines: ["HP 310", "Darkness"],
    footer: "#215 Evolving Skies",
    expectedNameSubstr: "Umbreon",
    expectedNumber: "215",
  },
  {
    label: "PSA Graded Sports Slab",
    category: "baseball",
    title: "PSA GEM MT 10",
    bodyLines: ["2018 TOPPS UPDATE", "SHOHEI OHTANI"],
    footer: "#US1 RC",
    expectedNameSubstr: "SHOHEI OHTANI",
    expectedNumber: "US1",
    expectedGrade: "10",
  },
];

async function renderCardPng(fixture: CardFixture): Promise<Buffer> {
  const width = 600;
  const height = 840;
  const bodySvg = fixture.bodyLines
    .map(
      (line, i) =>
        `<text x="48" y="${300 + i * 52}" font-family="Arial, Helvetica, sans-serif" font-size="32" fill="#111111">${line}</text>`
    )
    .join("");

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#ffffff" />
      <text x="48" y="88" font-family="Arial, Helvetica, sans-serif" font-size="36" font-weight="bold" fill="#000000">${fixture.title}</text>
      ${bodySvg}
      <text x="48" y="${height - 56}" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="bold" fill="#000000">${fixture.footer}</text>
    </svg>
  `;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function main() {
  const worker = await createWorker("eng");
  let failures = 0;

  try {
    for (const fixture of FIXTURES) {
      const pngBuf = await renderCardPng(fixture);
      const zones = await preprocessCardImageForOcr(pngBuf);

      const titleRes = await worker.recognize(decodeImageDataUrl(zones.titleZone));
      const numberRes = await worker.recognize(decodeImageDataUrl(zones.numberZone));
      const fullRes = await worker.recognize(decodeImageDataUrl(zones.fullNormalized));

      const combinedText = [titleRes.data.text, numberRes.data.text, fullRes.data.text]
        .filter(Boolean)
        .join("\n");
      const draft = parseOcrTextToCardDraft(combinedText, fixture.category);

      const nameOk = draft.name.toLowerCase().includes(fixture.expectedNameSubstr.toLowerCase());
      const numOk = !fixture.expectedNumber || draft.cardNumber === fixture.expectedNumber;
      const gradeOk = !fixture.expectedGrade || draft.gradeValue === fixture.expectedGrade;

      console.log(`\n[${fixture.label}]`);
      console.log(`  OCR draft: name="${draft.name}" cardNumber="${draft.cardNumber}" grade=${draft.gradeCompany ?? "-"}${draft.gradeValue ?? ""}`);

      if (!nameOk || !numOk || !gradeOk) {
        failures += 1;
        console.error(`  FAIL: expected name~"${fixture.expectedNameSubstr}", number="${fixture.expectedNumber ?? ""}", grade="${fixture.expectedGrade ?? ""}"`);
        console.error(`  Raw OCR:\n${combinedText.trim()}`);
      } else {
        console.log("  PASS");
      }
    }
  } finally {
    await worker.terminate();
  }

  if (failures > 0) {
    console.error(`\n${failures} scanning fixture(s) failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${FIXTURES.length} live OCR scanning fixtures passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
