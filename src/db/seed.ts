import { randomUUID } from "node:crypto";
import { count } from "drizzle-orm";
import { getDb, type WaxlyDb } from "./index";
import { cards, collections, priceSnapshots } from "./schema";

export function seedDatabase(db: WaxlyDb) {
  const [{ value: existingCount }] = db.select({ value: count() }).from(cards).all();
  if (existingCount > 0) {
    return { skipped: true, insertedCards: 0 };
  }

  const now = Date.now();
  const binderId = randomUUID();
  const vaultId = randomUUID();

  db.insert(collections)
    .values([
      {
        id: binderId,
        name: "Main Trade Binder",
        type: "binder",
        description: "MTG staples and raw rookies",
        createdAt: now,
      },
      {
        id: vaultId,
        name: "Graded Vault",
        type: "vault",
        description: "Slabbed sports & vintage cards",
        createdAt: now,
      },
    ])
    .run();

  const sampleCards = [
    {
      id: randomUUID(),
      collectionId: binderId,
      category: "mtg" as const,
      name: "Sheoldred, the Apocalypse",
      setName: "Dominaria United",
      cardNumber: "107",
      year: 2022,
      condition: "NM" as const,
      quantity: 2,
      costBasisCents: 5500,
      marketValueCents: 7800,
      attributes: JSON.stringify({ finish: "nonfoil" }),
      notes: "Commander staple",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: randomUUID(),
      collectionId: vaultId,
      category: "baseball" as const,
      name: "Shohei Ohtani",
      setName: "Topps Update",
      cardNumber: "US1",
      year: 2018,
      condition: "GRADED" as const,
      quantity: 1,
      costBasisCents: 18000,
      marketValueCents: 29500,
      attributes: JSON.stringify({
        player: "Shohei Ohtani",
        team: "Los Angeles Angels",
        isRookie: true,
        gradeCompany: "PSA",
        gradeValue: "10",
      }),
      notes: "RC PSA 10",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: randomUUID(),
      collectionId: binderId,
      category: "basketball" as const,
      name: "Victor Wembanyama",
      setName: "Panini Prizm",
      cardNumber: "136",
      year: 2023,
      condition: "NM" as const,
      quantity: 1,
      costBasisCents: 4500,
      marketValueCents: 6200,
      attributes: JSON.stringify({
        player: "Victor Wembanyama",
        team: "San Antonio Spurs",
        parallel: "Silver Prizm",
        isRookie: true,
      }),
      notes: "",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: randomUUID(),
      collectionId: vaultId,
      category: "football" as const,
      name: "Patrick Mahomes",
      setName: "Panini Donruss Optic",
      cardNumber: "177",
      year: 2017,
      condition: "GRADED" as const,
      quantity: 1,
      costBasisCents: 42000,
      marketValueCents: 68000,
      attributes: JSON.stringify({
        player: "Patrick Mahomes",
        team: "Kansas City Chiefs",
        parallel: "Holo",
        isRookie: true,
        gradeCompany: "PSA",
        gradeValue: "9",
      }),
      notes: "Rated Rookie Holo",
      createdAt: now,
      updatedAt: now,
    },
  ];

  db.insert(cards).values(sampleCards).run();

  db.insert(priceSnapshots)
    .values(
      sampleCards.map((c) => ({
        id: randomUUID(),
        cardId: c.id,
        marketValueCents: c.marketValueCents,
        source: "manual" as const,
        recordedAt: now,
      }))
    )
    .run();

  return { skipped: false, insertedCards: sampleCards.length };
}

if (require.main === module) {
  const db = getDb();
  const result = seedDatabase(db);
  console.log(
    result.skipped
      ? "Seed skipped: database already contains cards."
      : `Seeded ${result.insertedCards} sample cards.`
  );
}
