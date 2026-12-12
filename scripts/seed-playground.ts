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
import { findMatchingCard } from "../src/lib/duplicates";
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
  { category: "pokemon", name: "Lugias V (Alt Art)", setName: "Silver Tempest", num: "186", year: 2022, baseCents: 19500 },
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

const CONDITIONS: CardCondition[] = ["NM", "NM", "NM", "LP", "GRADED"];
const STATUSES: CardStatus[] = ["vaulted", "vaulted", "for_trade", "listed"];

function parseArgs() {
  const args = process.argv.slice(2);
  let cardCount = 5000;
  let reset = false;
  let empty = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--cards" && args[i + 1]) {
      const n = Number.parseInt(args[i + 1], 10);
      if (Number.isFinite(n) && n >= 0 && n <= 25000) cardCount = n;
    }
    if (args[i] === "--reset") reset = true;
    if (args[i] === "--empty") empty = true;
  }
  return { cardCount, reset, empty };
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function main() {
  const { cardCount, reset, empty } = parseArgs();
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

    for (let i = 0; i < cardCount; i++) {
      const template = SAMPLE_POOL[i % SAMPLE_POOL.length];
      const variantIndex = Math.floor(i / SAMPLE_POOL.length);
      const cardNumber = variantIndex === 0 ? template.num : `${template.num}-${variantIndex}`;
      const condition = CONDITIONS[randomInt(0, CONDITIONS.length - 1)];
      const status = STATUSES[randomInt(0, STATUSES.length - 1)];
      const quantity = status === "for_trade" ? randomInt(1, 3) : randomInt(1, 2);
      const isGraded = condition === "GRADED";
      const collectionId = isGraded
        ? binderIds[1].id
        : status === "for_trade"
          ? binderIds[2].id
          : binderIds[0].id;

      const lookupKey = `${collectionId}|${template.category}|${template.name.toLowerCase()}|${template.setName.toLowerCase()}|${cardNumber.toLowerCase()}|${condition}`;
      const duplicate = candidateMap.get(lookupKey) ?? findMatchingCard(
        {
          collectionId,
          category: template.category,
          name: template.name,
          setName: template.setName,
          cardNumber,
          condition,
        },
        []
      );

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
          attributes: JSON.stringify(
            isGraded ? { gradeCompany: "PSA", gradeValue: Math.random() > 0.45 ? "10" : "9" } : {}
          ),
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
    `Seeded ${cardCount} card entries (${uniqueInserted} new rows, ${mergedCount} quantity increments; ${totalPortfolioUnits} total units) and ${seededSalesCount} sales into playground DB: ${dbPath}`
  );
  console.log(`Login: ${TEST_USER_EMAIL} / ${TEST_USER_PASSWORD}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
