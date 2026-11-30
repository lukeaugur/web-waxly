import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { DataSyncView } from "@/components/DataSyncView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { getServerSession } from "@/lib/betterAuth";
import { NON_OWNED_STATUSES } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function DataSyncPage() {
  const session = await getServerSession();
  if (!session?.user) {
    redirect("/");
  }

  const userId = session.user.id;
  const db = getDb();

  const userCards = db
    .select()
    .from(cards)
    .where(and(eq(cards.userId, userId), notInArray(cards.status, [...NON_OWNED_STATUSES])))
    .orderBy(desc(cards.updatedAt))
    .all();

  const userCollections = db
    .select()
    .from(collections)
    .where(eq(collections.userId, userId))
    .orderBy(asc(collections.name))
    .all();

  const collectionNamesById: Record<string, string> = {};
  for (const col of userCollections) {
    collectionNamesById[col.id] = col.name;
  }

  return <DataSyncView cards={userCards} collectionNamesById={collectionNamesById} />;
}
