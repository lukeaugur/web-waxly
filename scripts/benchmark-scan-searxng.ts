/**
 * Real-world SearXNG card photo OCR benchmark (`pnpm test:scan:web`).
 * Uses cached fixtures in `tests/fixtures/scan-benchmark/` (+ `manifest.json`) by default
 * so runs require zero downloads or SearXNG access.
 * Pass `--refresh` to re-fetch up to 200 fresh images from WAXLY_SEARXNG_URL.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { decodeImageDataUrl, preprocessCardImageForOcr } from "../src/lib/ocrPreprocess";
import { extractOcrCandidateQueries, parseOcrTextToCardDraft } from "../src/lib/scanner";
import type { CardCategory } from "../src/lib/validation";

const SEARXNG_BASE = (process.env.WAXLY_SEARXNG_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
const FIXTURES_DIR = path.join(process.cwd(), "tests", "fixtures", "scan-benchmark");
const MANIFEST_PATH = path.join(FIXTURES_DIR, "manifest.json");
const REFRESH = process.argv.includes("--refresh");
fs.mkdirSync(FIXTURES_DIR, { recursive: true });

interface TargetCard {
  category: CardCategory;
  decade: string;
  query: string;
  expectName: string;
  isSlab?: boolean;
}

const TARGETS: TargetCard[] = [
  { category: "mtg", decade: "1990s", query: "Black Lotus Alpha mtg card photo", expectName: "Black Lotus" },
  { category: "mtg", decade: "1990s", query: "Lightning Bolt Revised mtg card", expectName: "Lightning Bolt" },
  { category: "mtg", decade: "1990s", query: "Force of Will Alliances mtg card", expectName: "Force of Will" },
  { category: "mtg", decade: "1990s", query: "Underground Sea Revised mtg card", expectName: "Underground Sea" },
  { category: "mtg", decade: "2000s", query: "Polluted Delta Onslaught mtg card", expectName: "Polluted Delta" },
  { category: "mtg", decade: "2000s", query: "Tarmogoyf Future Sight mtg card", expectName: "Tarmogoyf" },
  { category: "mtg", decade: "2000s", query: "Thoughtseize Lorwyn mtg card", expectName: "Thoughtseize" },
  { category: "mtg", decade: "2010s", query: "Snapcaster Mage Innistrad mtg card", expectName: "Snapcaster" },
  { category: "mtg", decade: "2010s", query: "Liliana of the Veil Innistrad mtg card", expectName: "Liliana" },
  { category: "mtg", decade: "2020s", query: "Sheoldred the Apocalypse mtg card", expectName: "Sheoldred" },
  { category: "mtg", decade: "2020s", query: "The One Ring mtg card", expectName: "One Ring" },
  { category: "mtg", decade: "2020s", query: "Orcish Bowmasters mtg card", expectName: "Orcish" },
  { category: "pokemon", decade: "1990s", query: "Charizard Base Set 1999 pokemon card", expectName: "Charizard" },
  { category: "pokemon", decade: "1990s", query: "Blastoise Base Set 1999 pokemon card", expectName: "Blastoise" },
  { category: "pokemon", decade: "1990s", query: "Venusaur Base Set 1999 pokemon card", expectName: "Venusaur" },
  { category: "pokemon", decade: "1990s", query: "Pikachu Base Set 1999 pokemon card", expectName: "Pikachu" },
  { category: "pokemon", decade: "2000s", query: "Lugia Neo Genesis pokemon card", expectName: "Lugia" },
  { category: "pokemon", decade: "2000s", query: "Gengar ex FireRed LeafGreen pokemon card", expectName: "Gengar" },
  { category: "pokemon", decade: "2010s", query: "Charizard GX Hidden Fates pokemon card", expectName: "Charizard" },
  { category: "pokemon", decade: "2010s", query: "Mewtwo EX pokemon card", expectName: "Mewtwo" },
  { category: "pokemon", decade: "2020s", query: "Umbreon VMAX Evolving Skies pokemon card", expectName: "Umbreon" },
  { category: "pokemon", decade: "2020s", query: "Pikachu ex Surging Sparks pokemon card", expectName: "Pikachu" },
  { category: "pokemon", decade: "2020s", query: "Giratina V Lost Origin pokemon card", expectName: "Giratina" },
  { category: "pokemon", decade: "2020s", query: "Rayquaza VMAX Evolving Skies pokemon card", expectName: "Rayquaza" },
  { category: "baseball", decade: "1950s", query: "1952 Topps Mickey Mantle 311 card", expectName: "Mantle" },
  { category: "baseball", decade: "1950s", query: "1954 Topps Hank Aaron 128 card", expectName: "Aaron" },
  { category: "baseball", decade: "1960s", query: "1968 Topps Nolan Ryan rookie card", expectName: "Ryan" },
  { category: "baseball", decade: "1970s", query: "1975 Topps George Brett 228 card", expectName: "Brett" },
  { category: "baseball", decade: "1980s", query: "1989 Upper Deck Ken Griffey Jr card", expectName: "Griffey" },
  { category: "baseball", decade: "1990s", query: "1993 SP Derek Jeter 279 card", expectName: "Jeter" },
  { category: "baseball", decade: "2000s", query: "2001 Topps Ichiro Suzuki card", expectName: "Ichiro" },
  { category: "baseball", decade: "2010s", query: "2018 Topps Update Shohei Ohtani US1 PSA", expectName: "Ohtani", isSlab: true },
  { category: "baseball", decade: "2010s", query: "2011 Topps Update Mike Trout US175 PSA", expectName: "Trout", isSlab: true },
  { category: "baseball", decade: "2020s", query: "2022 Topps Update Julio Rodriguez US44 card", expectName: "Rodriguez" },
  { category: "baseball", decade: "2020s", query: "2024 Topps Elly De La Cruz card", expectName: "Cruz" },
  { category: "baseball", decade: "2020s", query: "2024 Topps Paul Skenes rookie card", expectName: "Skenes" },
  { category: "basketball", decade: "1980s", query: "1986 Fleer Michael Jordan 57 PSA", expectName: "Jordan", isSlab: true },
  { category: "basketball", decade: "1990s", query: "1996 Topps Kobe Bryant 138 card", expectName: "Kobe" },
  { category: "basketball", decade: "2000s", query: "2003 Topps Chrome LeBron James 111 PSA", expectName: "LeBron", isSlab: true },
  { category: "basketball", decade: "2000s", query: "2009 Topps Stephen Curry 321 card", expectName: "Curry" },
  { category: "basketball", decade: "2010s", query: "2018 Panini Prizm Luka Doncic 280 PSA", expectName: "Luka", isSlab: true },
  { category: "basketball", decade: "2010s", query: "2013 Panini Prizm Giannis 290 card", expectName: "Giannis" },
  { category: "basketball", decade: "2020s", query: "2023 Panini Prizm Victor Wembanyama 136 card", expectName: "Wembanyama" },
  { category: "basketball", decade: "2020s", query: "2020 Panini Prizm Anthony Edwards 258 card", expectName: "Edwards" },
  { category: "football", decade: "1980s", query: "1981 Topps Joe Montana 216 card", expectName: "Montana" },
  { category: "football", decade: "1980s", query: "1986 Topps Jerry Rice 161 card", expectName: "Rice" },
  { category: "football", decade: "2000s", query: "2000 Bowman Tom Brady 236 PSA", expectName: "Brady", isSlab: true },
  { category: "football", decade: "2010s", query: "2017 Panini Prizm Patrick Mahomes 269 PSA", expectName: "Mahomes", isSlab: true },
  { category: "football", decade: "2010s", query: "2018 Panini Prizm Josh Allen 205 card", expectName: "Allen" },
  { category: "football", decade: "2020s", query: "2020 Panini Prizm Joe Burrow 307 card", expectName: "Burrow" },
  { category: "football", decade: "2020s", query: "2023 Panini Prizm CJ Stroud 339 card", expectName: "Stroud" },
  { category: "football", decade: "2020s", query: "2024 Panini Prizm Jayden Daniels card", expectName: "Daniels" },
  { category: "yugioh", decade: "2000s", query: "Blue Eyes White Dragon LOB 001 yugioh card", expectName: "Blue" },
  { category: "yugioh", decade: "2000s", query: "Dark Magician LOB 005 yugioh card", expectName: "Dark Magician" },
  { category: "yugioh", decade: "2020s", query: "Accesscode Talker yugioh card", expectName: "Accesscode" },
  { category: "yugioh", decade: "2020s", query: "SP Little Knight yugioh card", expectName: "Little Knight" },
  { category: "lorcana", decade: "2020s", query: "Elsa Spirit of Winter Enchanted lorcana card", expectName: "Elsa" },
  { category: "lorcana", decade: "2020s", query: "Mickey Mouse Brave Little Tailor lorcana card", expectName: "Mickey" },
];

interface DownloadedCard {
  target: TargetCard;
  file: string;
}

async function fetchImagesForTarget(
  target: TargetCard,
  maxPerQuery: number,
  seenUrls: Set<string>,
  idx: number
): Promise<DownloadedCard[]> {
  const out: DownloadedCard[] = [];
  const searchUrl = `${SEARXNG_BASE}/search?q=${encodeURIComponent(target.query)}&categories=images&format=json`;
  let json: { results?: Array<{ img_src?: string }> };
  try {
    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return out;
    json = (await res.json()) as typeof json;
  } catch {
    return out;
  }

  for (const r of json.results ?? []) {
    if (out.length >= maxPerQuery) break;
    const imgUrl = (r.img_src ?? "").trim();
    if (!imgUrl.startsWith("https://") || seenUrls.has(imgUrl)) continue;
    seenUrls.add(imgUrl);

    try {
      const imgRes = await fetch(imgUrl, {
        headers: { "User-Agent": "Waxly/1.0", Accept: "image/*" },
        signal: AbortSignal.timeout(6000),
      });
      if (!imgRes.ok) continue;
      if (!(imgRes.headers.get("content-type") ?? "").startsWith("image/")) continue;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.byteLength < 8000 || buf.byteLength > 8_000_000) continue;

      const meta = await sharp(buf).metadata();
      if (!meta.width || !meta.height || meta.width < 250 || meta.height < 250) continue;

      const fileName = `${idx}-${out.length}-${target.category}.jpg`;
      const fullPath = path.join(FIXTURES_DIR, fileName);
      await sharp(buf).rotate().resize({ width: 700, withoutEnlargement: true }).jpeg({ quality: 88 }).toFile(fullPath);
      out.push({ target, file: fullPath });
    } catch {
      // Skip unreachable or corrupt web image
    }
  }
  return out;
}

function loadCachedFixtures(): DownloadedCard[] {
  if (fs.existsSync(MANIFEST_PATH)) {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) as Array<{
      file: string;
      target: TargetCard;
    }>;
    return manifest
      .map((entry) => ({
        target: entry.target,
        file: path.join(FIXTURES_DIR, entry.file),
      }))
      .filter((entry) => fs.existsSync(entry.file));
  }

  // Bootstrap manifest from existing `<idx>-<n>-<category>.jpg` fixture files
  const files = fs
    .readdirSync(FIXTURES_DIR)
    .filter((f) => f.endsWith(".jpg"))
    .sort((a, b) => a.localeCompare(b));
  const items: DownloadedCard[] = [];
  for (const file of files) {
    const m = file.match(/^(\d+)-\d+-/);
    if (!m) continue;
    const target = TARGETS[Number(m[1])];
    if (!target) continue;
    items.push({ target, file: path.join(FIXTURES_DIR, file) });
  }
  if (items.length > 0) {
    saveManifest(items);
  }
  return items;
}

function saveManifest(items: DownloadedCard[]) {
  const manifest = items.map((entry) => ({
    file: path.basename(entry.file),
    target: entry.target,
  }));
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
}

async function main() {
  const targetTotal = Math.max(1, Number.parseInt(process.env.SCAN_BENCH_LIMIT || "200", 10) || 200);
  const downloaded: DownloadedCard[] = REFRESH ? [] : loadCachedFixtures();

  if (downloaded.length === 0) {
    const seenUrls = new Set<string>();
    console.log(`Fetching up to ${targetTotal} real card images from SearXNG (${SEARXNG_BASE})...`);
    for (let i = 0; i < TARGETS.length && downloaded.length < targetTotal; i++) {
      const items = await fetchImagesForTarget(TARGETS[i], 4, seenUrls, i);
      downloaded.push(...items);
    }
    if (downloaded.length > 0) {
      saveManifest(downloaded);
    }
  } else {
    console.log(`Using ${downloaded.length} cached card images from tests/fixtures/scan-benchmark/ (pass --refresh to re-fetch).`);
  }

  if (downloaded.length === 0) {
    console.error("No images found or fetched. Run with --refresh while SearXNG is running.");
    process.exit(1);
  }

  const testSet = downloaded.slice(0, targetTotal);
  const byCat = new Map<string, { pass: number; multi: number; fail: number }>();
  const bump = (k: string, r: "pass" | "multi" | "fail") => {
    const cur = byCat.get(k) ?? { pass: 0, multi: 0, fail: 0 };
    cur[r]++;
    byCat.set(k, cur);
  };

  let pass = 0;
  let multi = 0;
  let fail = 0;
  const worker = await createWorker("eng");
  const startMs = Date.now();
  try {
    for (const item of testSet) {
      const buf = fs.readFileSync(item.file);
      const zones = await preprocessCardImageForOcr(buf);
      const [tRes, nRes, fRes] = await Promise.all([
        worker.recognize(decodeImageDataUrl(zones.titleZone)),
        worker.recognize(decodeImageDataUrl(zones.numberZone)),
        worker.recognize(decodeImageDataUrl(zones.fullNormalized)),
      ]);
      const fullText = [tRes.data.text, nRes.data.text, fRes.data.text].filter(Boolean).join("\n");
      const draft = parseOcrTextToCardDraft(fullText, item.target.category);
      const candidates = extractOcrCandidateQueries(fullText, draft.name, 4);
      const expectLower = item.target.expectName.toLowerCase();

      if (draft.name.toLowerCase().includes(expectLower)) {
        pass++;
        bump(item.target.category, "pass");
      } else if (candidates.some((c) => c.toLowerCase().includes(expectLower))) {
        multi++;
        bump(item.target.category, "multi");
      } else {
        fail++;
        bump(item.target.category, "fail");
      }
    }
  } finally {
    await worker.terminate();
  }

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\n=== SEARXNG REAL-PHOTO BENCHMARK (${testSet.length} images, ${elapsed}s) ===`);
  console.log(`  Primary draft exact:      ${pass}/${testSet.length} (${((pass / testSet.length) * 100).toFixed(1)}%)`);
  console.log(`  Recovered by multi-line:  ${multi}/${testSet.length} (${((multi / testSet.length) * 100).toFixed(1)}%)`);
  console.log(`  Combined reach:           ${pass + multi}/${testSet.length} (${(((pass + multi) / testSet.length) * 100).toFixed(1)}%)`);
  console.log(`  Missed (OCR/noisy image): ${fail}/${testSet.length} (${((fail / testSet.length) * 100).toFixed(1)}%)`);
  console.log("\n=== BY GAME ===");
  for (const [k, v] of byCat.entries()) {
    const t = v.pass + v.multi + v.fail;
    console.log(`  ${k.padEnd(12)} primary=${v.pass}/${t} | multi=${v.multi} | fail=${v.fail}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
