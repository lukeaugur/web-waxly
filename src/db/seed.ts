import { randomUUID } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb, type WaxlyDb } from "./index";
import { account, cards, collections, priceSnapshots, user } from "./schema";

export const TEST_USER_ID = "waxly-test-user";
export const TEST_USER_EMAIL = "test@waxly.local";
export const TEST_USER_PASSWORD = "WaxlyTest123!";
export const TEST_USER_NAME = "Test Collector";

export function ensureTestUser(db: WaxlyDb) {
  const now = new Date();
  db.insert(user)
    .values({
      id: TEST_USER_ID,
      name: TEST_USER_NAME,
      email: TEST_USER_EMAIL,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
}

export async function ensureTestUserCredential(db: WaxlyDb) {
  ensureTestUser(db);
  const existing = db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, TEST_USER_ID), eq(account.providerId, "credential")))
    .get();
  if (existing) return;

  const passwordHash = await hashPassword(TEST_USER_PASSWORD);
  const now = new Date();
  db.insert(account)
    .values({
      id: `cred-${TEST_USER_ID}`,
      accountId: TEST_USER_ID,
      providerId: "credential",
      userId: TEST_USER_ID,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
}

export function seedDatabase(db: WaxlyDb) {
  ensureTestUser(db);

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
        userId: TEST_USER_ID,
        name: "Main Trade Binder",
        type: "binder",
        description: "MTG staples and raw rookies",
        createdAt: now,
      },
      {
        id: vaultId,
        userId: TEST_USER_ID,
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
      userId: TEST_USER_ID,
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
      userId: TEST_USER_ID,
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
      userId: TEST_USER_ID,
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
      userId: TEST_USER_ID,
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
  ensureTestUserCredential(db)
    .then(() => {
      const result = seedDatabase(db);
      console.log(
        result.skipped
          ? "Seed skipped: database already contains cards."
          : `Seeded ${result.insertedCards} sample cards for ${TEST_USER_EMAIL}.`
      );
    })
    .catch((err) => {
      console.error("Failed to seed database:", err);
      process.exit(1);
    });
}
