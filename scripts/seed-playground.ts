import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { getDb } from "../src/db";
import {
  appSettings,
  cards,
  collections,
  notifications,
  portfolioDailySnapshots,
  priceSnapshots,
  sales,
} from "../src/db/schema";
import {
  ensureTestUserCredential,
  TEST_USER_EMAIL,
  TEST_USER_ID,
  TEST_USER_PASSWORD,
} from "../src/db/seed";
import type { CardCondition, CardStatus, CostBasisSource } from "../src/lib/validation";

const SAMPLE_POOL = [
  { category: "mtg", name: "Sheoldred, the Apocalypse", setName: "Dominaria United", num: "107", year: 2022, baseCents: 7800 },
  { category: "mtg", name: "The One Ring", setName: "The Lord of the Rings", num: "246", year: 2023, baseCents: 9500 },
  { category: "mtg", name: "Orcish Bowmasters", setName: "The Lord of the Rings", num: "103", year: 2023, baseCents: 4600 },
  { category: "mtg", name: "Ragavan, Nimble Pilferer", setName: "Modern Horizons 2", num: "138", year: 2021, baseCents: 4200 },
  { category: "mtg", name: "Force of Will", setName: "Dominaria Remastered", num: "50", year: 2023, baseCents: 6800 },
  { category: "pokemon", name: "Umbreon VMAX (Alt Art)", setName: "Evolving Skies", num: "215", year: 2021, baseCents: 89000 },
  { category: "pokemon", name: "Charizard ex (SIR)", setName: "151", num: "199", year: 2023, baseCents: 18500 },
  { category: "pokemon", name: "Pikachu ex (SIR)", setName: "Surging Sparks", num: "238", year: 2024, baseCents: 34000 },
  { category: "pokemon", name: "Lugia V (Alt Art)", setName: "Silver Tempest", num: "186", year: 2022, baseCents: 19500 },
  { category: "baseball", name: "Shohei Ohtani", setName: "2018 Topps Update", num: "US1", year: 2018, baseCents: 14500 },
  { category: "baseball", name: "Paul Skenes", setName: "2024 Topps Chrome Update", num: "USC27", year: 2024, baseCents: 6500 },
  { category: "baseball", name: "Elly De La Cruz", setName: "2024 Topps Series 1", num: "141", year: 2024, baseCents: 2400 },
  { category: "basketball", name: "Victor Wembanyama", setName: "2023-24 Panini Prizm", num: "136", year: 2023, baseCents: 12000 },
  { category: "basketball", name: "Anthony Edwards", setName: "2020-21 Panini Prizm", num: "258", year: 2020, baseCents: 9500 },
  { category: "football", name: "Jayden Daniels", setName: "2024 Panini Prizm", num: "347", year: 2024, baseCents: 8500 },
  { category: "football", name: "C.J. Stroud", setName: "2023 Panini Prizm", num: "339", year: 2023, baseCents: 5400 },
  { category: "marvel", name: "Spider-Man (Gold /50)", setName: "Topps Chrome Marvel", num: "1", year: 2024, baseCents: 16000 },
  { category: "marvel", name: "Wolverine", setName: "Marvel Masterpieces", num: "45", year: 2022, baseCents: 7200 },
  { category: "yugioh", name: "Blue-Eyes White Dragon", setName: "Legend of Blue Eyes White Dragon", num: "LOB-001", year: 2002, baseCents: 12500 },
  { category: "lorcana", name: "Elsa - Spirit of Winter", setName: "The First Chapter", num: "207", year: 2023, baseCents: 82000 },
] as const;

const CATEGORY_SETS: Record<string, Array<{ setName: string; year: number }>> = {
  mtg: [
    { setName: "Dominaria United", year: 2022 },
    { setName: "The Lord of the Rings", year: 2023 },
    { setName: "Modern Horizons 3", year: 2024 },
    { setName: "Foundations", year: 2024 },
    { setName: "Bloomburrow", year: 2024 },
    { setName: "Duskmourn: House of Horror", year: 2024 },
  ],
  pokemon: [
    { setName: "Evolving Skies", year: 2021 },
    { setName: "151", year: 2023 },
    { setName: "Surging Sparks", year: 2024 },
    { setName: "Silver Tempest", year: 2022 },
    { setName: "Twilight Masquerade", year: 2024 },
    { setName: "Crown Zenith", year: 2023 },
  ],
  baseball: [
    { setName: "2018 Topps Update", year: 2018 },
    { setName: "2024 Topps Chrome Update", year: 2024 },
    { setName: "2024 Topps Series 1", year: 2024 },
    { setName: "2023 Bowman Chrome", year: 2023 },
    { setName: "2024 Topps Series 2", year: 2024 },
  ],
  basketball: [
    { setName: "2023-24 Panini Prizm", year: 2023 },
    { setName: "2020-21 Panini Prizm", year: 2020 },
    { setName: "2023-24 Panini Optic", year: 2024 },
    { setName: "2022-23 Panini Select", year: 2023 },
  ],
  football: [
    { setName: "2024 Panini Prizm", year: 2024 },
    { setName: "2023 Panini Prizm", year: 2023 },
    { setName: "2024 Donruss Optic", year: 2024 },
    { setName: "2023 Panini Mosaic", year: 2023 },
  ],
  marvel: [
    { setName: "Topps Chrome Marvel", year: 2024 },
    { setName: "Marvel Masterpieces", year: 2022 },
    { setName: "Upper Deck Marvel Allure", year: 2023 },
    { setName: "Fleer Ultra Avengers", year: 2023 },
  ],
  yugioh: [
    { setName: "Legend of Blue Eyes White Dragon", year: 2002 },
    { setName: "Quarter Century Bonanza", year: 2024 },
    { setName: "Rarity Collection II", year: 2024 },
    { setName: "Age of Overlord", year: 2023 },
  ],
  lorcana: [
    { setName: "The First Chapter", year: 2023 },
    { setName: "Rise of the Floodborn", year: 2023 },
    { setName: "Into the Inklands", year: 2024 },
    { setName: "Shimmering Skies", year: 2024 },
  ],
};

const CATEGORY_EXTRA_NAMES: Record<string, string[]> = {
  mtg: [
    "Lightning Bolt", "Counterspell", "Sol Ring", "Thoughtseize", "Path to Exile",
    "Llanowar Elves", "Birds of Paradise", "Rhystic Study", "Smothering Tithe", "Cyclonic Rift",
    "Demonic Tutor", "Swords to Plowshares", "Mystical Tutor", "Dark Ritual", "Brainstorm",
    "Fatal Push", "Fable of the Mirror-Breaker", "Atraxa, Grand Unifier", "Nadu, Winged Wisdom", "Phlage, Titan of Fire's Fury",
  ],
  pokemon: [
    "Eevee", "Gengar", "Mewtwo", "Rayquaza", "Gardevoir ex",
    "Dragapult ex", "Roaring Moon ex", "Iron Valiant ex", "Lucario", "Greninja ex",
    "Espeon VMAX", "Sylveon VMAX", "Giratina V", "Mew ex", "Snorlax",
    "Dragonite V", "Zapdos ex", "Alakazam ex", "Tyranitar", "Mimikyu",
  ],
  baseball: [
    "Aaron Judge", "Juan Soto", "Mike Trout", "Mookie Betts", "Ronald Acuña Jr.",
    "Bobby Witt Jr.", "Gunnar Henderson", "Corbin Carroll", "Jackson Holliday", "Julio Rodríguez",
    "Bryce Harper", "Freddie Freeman", "Trea Turner", "Corey Seager", "Yordan Alvarez",
    "Fernando Tatis Jr.", "Adley Rutschman", "Wyatt Langford", "Jackson Merrill", "Spencer Strider",
  ],
  basketball: [
    "Luka Dončić", "Nikola Jokić", "Giannis Antetokounmpo", "Shai Gilgeous-Alexander", "Jayson Tatum",
    "Stephen Curry", "LeBron James", "Kevin Durant", "Ja Morant", "Tyrese Haliburton",
    "Paolo Banchero", "Chet Holmgren", "Jalen Brunson", "Devin Booker", "Tyrese Maxey",
    "Scottie Barnes", "Brandon Miller", "LaMelo Ball", "Zion Williamson", "Cade Cunningham",
  ],
  football: [
    "Patrick Mahomes", "Josh Allen", "Lamar Jackson", "Joe Burrow", "Justin Jefferson",
    "Ja'Marr Chase", "Caleb Williams", "Drake Maye", "Marvin Harrison Jr.", "Malik Nabers",
    "Amon-Ra St. Brown", "CeeDee Lamb", "Puka Nacua", "Jahmyr Gibbs", "Bijan Robinson",
    "Jalen Hurts", "Brock Purdy", "Jordan Love", "Anthony Richardson", "Tua Tagovailoa",
  ],
  marvel: [
    "Iron Man", "Captain America", "Thor", "Hulk", "Black Panther",
    "Deadpool", "Venom", "Doctor Doom", "Magneto", "Jean Grey",
    "Scarlet Witch", "Storm", "Cyclops", "Nightcrawler", "Gambit",
    "Silver Surfer", "Daredevil", "Punisher", "Ghost Rider", "Moon Knight",
  ],
  yugioh: [
    "Dark Magician", "Red-Eyes Black Dragon", "Ash Blossom", "Infinite Impermanence", "Effect Veiler",
    "Nibiru", "Crossout Designator", "Called by the Grave", "Triple Tactics Talent", "S:P Little Knight",
    "Accesscode Talker", "Apollousa", "Baronne de Fleur", "Divine Arsenal AA-ZEUS", "Stardust Dragon",
    "Cyber Dragon", "Black Luster Soldier", "Kuriboh", "Harpie's Feather Duster", "Raigeki",
  ],
  lorcana: [
    "Mickey Mouse - Brave Little Tailor", "Rapunzel - Gifted with Healing", "Belle - Strange but Special", "Stitch - Carefree Surfer", "Maleficent - Monstrous Dragon",
    "Tinker Bell - Giant Fairy", "Ariel - Spectacular Singer", "Beast - Tragic Hero", "Cinderella - Ballroom Sensation", "Hades - Infernal Schemer",
    "Genie - On the Job", "Aladdin - Heroic Outlaw", "Mulan - Imperial Soldier", "Simba - Returned King", "Tamatoa - Shiny!",
    "Ursula - Deceiver of All", "Robin Hood - Champion of Sherwood", "Bucky - Squirrel Squeak Tutor", "Diablo - Devoted Herald", "Maui - Hero to All",
  ],
};

const VARIATIONS = [
  "",
  "Foil",
  "Silver Prizm",
  "Refractor",
  "Reverse Holo",
  "Borderless",
  "Showcase",
  "Parallel /99",
  "Hyper",
  "Etched",
] as const;

interface CardTemplate {
  category: string;
  name: string;
  setName: string;
  num: string;
  year: number;
  baseCents: number;
  variation: string;
}

function buildUniqueTemplatePool(uniqueCount: number): CardTemplate[] {
  const pool: CardTemplate[] = SAMPLE_POOL.map((t) => ({ ...t, variation: "" }));
  const cats = Object.keys(CATEGORY_SETS);
  let idx = 0;

  while (pool.length < uniqueCount) {
    const category = cats[idx % cats.length];
    const sets = CATEGORY_SETS[category];
    const names = CATEGORY_EXTRA_NAMES[category];
    const setEntry = sets[Math.floor(idx / cats.length) % sets.length];
    const baseName = names[Math.floor(idx / (cats.length * sets.length)) % names.length];
    const variation = VARIATIONS[Math.floor(idx / (cats.length * sets.length * names.length)) % VARIATIONS.length];
    const seqNum = Math.floor(idx / cats.length) + 1;

    // Realistic price spread: ~55% budget ($1-$10), ~30% mid ($10-$60), ~15% chase ($60-$450)
    const tierRoll = (idx * 37) % 100;
    const baseCents =
      tierRoll < 55
        ? 100 + ((idx * 83) % 900)
        : tierRoll < 85
          ? 1000 + ((idx * 211) % 5000)
          : 6000 + ((idx * 643) % 39000);

    pool.push({
      category,
      name: variation ? `${baseName} (${variation})` : baseName,
      setName: setEntry.setName,
      num: String(seqNum).padStart(3, "0"),
      year: setEntry.year,
      baseCents,
      variation,
    });
    idx += 1;
  }

  return pool.slice(0, uniqueCount);
}

const CONDITIONS: CardCondition[] = ["NM", "NM", "NM", "LP", "GRADED"];
const STATUSES: CardStatus[] = ["vaulted", "vaulted", "for_trade", "listed"];

function parseArgs() {
  const args = process.argv.slice(2);
  let cardCount = 5000;
  let uniqueCount = 2000;
  let reset = false;
  let empty = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--cards" && args[i + 1]) {
      const n = Number.parseInt(args[i + 1], 10);
      if (Number.isFinite(n) && n >= 0 && n <= 25000) cardCount = n;
    }
    if (args[i] === "--unique" && args[i + 1]) {
      const n = Number.parseInt(args[i + 1], 10);
      if (Number.isFinite(n) && n >= 1 && n <= 25000) uniqueCount = n;
    }
    if (args[i] === "--reset") reset = true;
    if (args[i] === "--empty") empty = true;
  }
  if (cardCount < uniqueCount) uniqueCount = cardCount;
  return { cardCount, uniqueCount, reset, empty };
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function main() {
  const { cardCount, uniqueCount, reset, empty } = parseArgs();
  const dbPath = process.env.WAXLY_DB_PATH || path.join(process.cwd(), "data", "playground.db");
  process.env.WAXLY_DB_PATH = dbPath;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = getDb();
  await ensureTestUserCredential(db);

  if (reset || empty) {
    db.transaction((tx) => {
      tx.delete(notifications).where(eq(notifications.userId, TEST_USER_ID)).run();
      tx.delete(sales).where(eq(sales.userId, TEST_USER_ID)).run();
      tx.delete(cards).where(eq(cards.userId, TEST_USER_ID)).run();
      tx.delete(collections).where(eq(collections.userId, TEST_USER_ID)).run();
      tx.delete(portfolioDailySnapshots).where(eq(portfolioDailySnapshots.userId, TEST_USER_ID)).run();
      tx.delete(appSettings).where(eq(appSettings.userId, TEST_USER_ID)).run();
    });
  }

  if (empty) {
    console.log(`Playground DB reset (empty onboarding state) at: ${dbPath}`);
    console.log(`Login: ${TEST_USER_EMAIL} / ${TEST_USER_PASSWORD}`);
    return;
  }

  const now = Date.now();
  const dayMs = 86_400_000;
  const enabledCats = [
    "mtg",
    "pokemon",
    "baseball",
    "basketball",
    "football",
    "marvel",
    "yugioh",
    "lorcana",
  ];

  db.insert(appSettings)
    .values({
      userId: TEST_USER_ID,
      key: "enabled_categories",
      value: JSON.stringify(enabledCats),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [appSettings.userId, appSettings.key],
      set: { value: JSON.stringify(enabledCats), updatedAt: now },
    })
    .run();

  const binderTemplates = [
    { name: "Main Binder", type: "binder" as const, desc: "Top-loader & 9-pocket binder" },
    { name: "PSA Vault", type: "vault" as const, desc: "Graded slabs" },
    { name: "Trade Box", type: "box" as const, desc: "Card-show trade inventory" },
  ];

  let uniqueInserted = 0;
  let mergedCount = 0;
  let totalPortfolioUnits = 0;
  let seededSalesCount = 0;

  db.transaction((tx) => {
    const existingCollections = tx
      .select({ id: collections.id, name: collections.name })
      .from(collections)
      .where(eq(collections.userId, TEST_USER_ID))
      .all();
    const collectionByName = new Map(existingCollections.map((c) => [c.name, c.id]));

    const binderIds = binderTemplates.map((b) => {
      const existingId = collectionByName.get(b.name);
      if (existingId) {
        return { ...b, id: existingId };
      }
      const id = randomUUID();
      tx.insert(collections)
        .values({
          id,
          userId: TEST_USER_ID,
          name: b.name,
          type: b.type,
          description: b.desc,
          createdAt: now,
        })
        .run();
      return { ...b, id };
    });

    const existingCandidates = tx
      .select({
        id: cards.id,
        collectionId: cards.collectionId,
        category: cards.category,
        name: cards.name,
        setName: cards.setName,
        cardNumber: cards.cardNumber,
        condition: cards.condition,
        quantity: cards.quantity,
        costBasisCents: cards.costBasisCents,
        marketValueCents: cards.marketValueCents,
      })
      .from(cards)
      .where(eq(cards.userId, TEST_USER_ID))
      .all();

    let totalMarket = existingCandidates.reduce((sum, c) => sum + c.marketValueCents * c.quantity, 0);
    let totalCost = existingCandidates.reduce((sum, c) => sum + c.costBasisCents * c.quantity, 0);
    const candidateMap = new Map<string, (typeof existingCandidates)[number]>();
    for (const c of existingCandidates) {
      const key = `${c.collectionId ?? ""}|${c.category}|${c.name.toLowerCase()}|${c.setName.toLowerCase()}|${c.cardNumber.toLowerCase()}|${c.condition}`;
      candidateMap.set(key, c);
    }

    const templatePool = buildUniqueTemplatePool(uniqueCount);
    const totalPriceIterations = Math.max(cardCount, templatePool.length);

    for (let i = 0; i < totalPriceIterations; i++) {
      const template = templatePool[i % templatePool.length];
      const cardNumber = template.num;
      const isInitialUniquePass = i < templatePool.length;
      const condition = CONDITIONS[randomInt(0, CONDITIONS.length - 1)];
      const status = STATUSES[randomInt(0, STATUSES.length - 1)];
      const quantity = status === "for_trade" ? randomInt(1, 3) : randomInt(1, 2);
      const isGraded = condition === "GRADED";
      const collectionId = isGraded
        ? binderIds[1].id
        : status === "for_trade"
          ? binderIds[2].id
          : binderIds[0].id;

      // On the initial pass, guarantee every template creates its own unique card row
      const lookupKey = isInitialUniquePass
        ? `${collectionId}|${template.category}|${template.name.toLowerCase()}|${template.setName.toLowerCase()}|${cardNumber.toLowerCase()}|${condition}`
        : `${template.category}|${template.name.toLowerCase()}|${template.setName.toLowerCase()}|${cardNumber.toLowerCase()}`;
      const existingByTemplate = isInitialUniquePass
        ? candidateMap.get(lookupKey)
        : existingCandidates[i % existingCandidates.length];
      const duplicate = existingByTemplate;

      if (duplicate) {
        duplicate.quantity += quantity;
        tx.update(cards)
          .set({
            quantity: duplicate.quantity,
            updatedAt: now,
          })
          .where(and(eq(cards.id, duplicate.id), eq(cards.userId, TEST_USER_ID)))
          .run();
        totalMarket += duplicate.marketValueCents * quantity;
        totalCost += duplicate.costBasisCents * quantity;
        mergedCount += 1;
        continue;
      }

      const multiplier = isGraded ? 2.4 : 1;
      const roll = Math.random();
      const costBasisSource: CostBasisSource =
        roll < 0.1 ? "unknown" : roll < 0.25 ? "pulled" : "manual";
      const rawCostBasis = Math.round(
        template.baseCents * multiplier * (0.65 + Math.random() * 0.45)
      );
      const costBasisCents = costBasisSource === "manual" ? rawCostBasis : 0;
      const deltaPct = -0.22 + Math.random() * 0.55; // -22% to +33%
      const marketValueCents = Math.max(100, Math.round(rawCostBasis * (1 + deltaPct)));
      const listedPriceCents =
        Math.random() < 0.6
          ? Math.round(marketValueCents * (1.05 + Math.random() * 0.35))
          : 0;
      const prev30dCents = Math.max(100, Math.round(marketValueCents * (0.82 + Math.random() * 0.36)));
      const athCents = Math.max(marketValueCents, prev30dCents);
      const cardId = randomUUID();

      totalMarket += marketValueCents * quantity;
      totalCost += costBasisCents * quantity;

      tx.insert(cards)
        .values({
          id: cardId,
          userId: TEST_USER_ID,
          collectionId,
          category: template.category,
          name: template.name,
          setName: template.setName,
          cardNumber,
          year: template.year,
          condition,
          status,
          quantity,
          costBasisCents,
          costBasisSource,
          marketValueCents,
          listedPriceCents,
          priceLocked: false,
          priceConfidence: isGraded ? "high" : Math.random() > 0.3 ? "high" : "medium",
          priceSampleCount: isGraded ? 5 : randomInt(2, 5),
          athCents,
          prev30dCents,
          lastPriceSyncAt: now - randomInt(1, 48) * 3_600_000,
          lastPriceSyncStatus: "updated",
          attributes: JSON.stringify({
            ...(isGraded ? { gradeCompany: "PSA", gradeValue: Math.random() > 0.45 ? "10" : "9" } : {}),
            ...(template.variation ? { variation: template.variation } : {}),
          }),
          gradeCompany: isGraded ? "PSA" : null,
          gradeValue: isGraded ? (Math.random() > 0.45 ? "10" : "9") : null,
          notes: "",
          createdAt: now - randomInt(1, 30) * dayMs,
          updatedAt: now - randomInt(0, 72) * 3_600_000,
        })
        .run();

      const created = {
        id: cardId,
        collectionId,
        category: template.category,
        name: template.name,
        setName: template.setName,
        cardNumber,
        condition,
        quantity,
        costBasisCents,
        marketValueCents,
      };
      existingCandidates.push(created);
      candidateMap.set(lookupKey, created);
      uniqueInserted += 1;

      // Seed 4 historical snapshots per card for sparklines
      for (const daysAgo of [30, 20, 10, 0]) {
        const snapVal =
          daysAgo === 30
            ? prev30dCents
            : daysAgo === 0
              ? marketValueCents
              : Math.round(prev30dCents + ((marketValueCents - prev30dCents) * (30 - daysAgo)) / 30);
        tx.insert(priceSnapshots)
          .values({
            id: randomUUID(),
            cardId,
            marketValueCents: snapVal,
            sampleCount: 3,
            confidence: "high",
            granularity: "daily",
            source: "api",
            recordedAt: now - daysAgo * dayMs,
          })
          .run();
      }
    }

    totalPortfolioUnits = existingCandidates.reduce((sum, c) => sum + c.quantity, 0);

    // Seed sample sales so /transactions (Sales & All Activity) and Realized P&L have realistic test data
    const platforms = ["eBay", "TCGplayer", "Card Show", "Local Card Shop"] as const;
    const sampleSaleCandidates = existingCandidates.slice(0, 15);
    for (let sIdx = 0; sIdx < sampleSaleCandidates.length; sIdx++) {
      const target = sampleSaleCandidates[sIdx];
      const salePriceCents = Math.max(
        100,
        Math.round(target.costBasisCents * (0.85 + Math.random() * 0.6))
      );
      const platform = platforms[sIdx % platforms.length];
      const feesCents = platform === "eBay" || platform === "TCGplayer" ? Math.round(salePriceCents * 0.13) : 0;
      const shippingCents = platform === "eBay" || platform === "TCGplayer" ? 450 : 0;
      tx.insert(sales)
        .values({
          id: randomUUID(),
          userId: TEST_USER_ID,
          cardId: target.id,
          cardName: target.name,
          category: target.category,
          setName: target.setName,
          quantity: 1,
          costBasisCents: target.costBasisCents,
          salePriceCents,
          feesCents,
          shippingCents,
          platform,
          notes: "Seeded playground sale",
          soldAt: now - randomInt(1, 28) * dayMs,
        })
        .run();
      seededSalesCount += 1;
    }

    // Seed 30 days of portfolio history
    for (let d = 30; d >= 0; d--) {
      const ts = now - d * dayMs;
      const dateStr = new Date(ts).toISOString().slice(0, 10);
      const factor = 0.88 + ((30 - d) / 30) * 0.12 + (Math.random() - 0.5) * 0.03;
      tx.insert(portfolioDailySnapshots)
        .values({
          userId: TEST_USER_ID,
          date: dateStr,
          timestamp: ts,
          marketValueCents: Math.round(totalMarket * factor),
          costBasisCents: totalCost,
          cardCount: totalPortfolioUnits,
          updatedAt: ts,
        })
        .onConflictDoUpdate({
          target: [portfolioDailySnapshots.userId, portfolioDailySnapshots.date],
          set: {
            marketValueCents: Math.round(totalMarket * factor),
            costBasisCents: totalCost,
            cardCount: totalPortfolioUnits,
            updatedAt: ts,
          },
        })
        .run();
    }
  });

  console.log(
    `Seeded ${cardCount} card entries (${uniqueInserted} new unique rows, ${mergedCount} quantity increments; ${totalPortfolioUnits} total units) and ${seededSalesCount} sales into playground DB: ${dbPath}`
  );
  console.log(`Login: ${TEST_USER_EMAIL} / ${TEST_USER_PASSWORD}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
