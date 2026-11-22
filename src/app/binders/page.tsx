import { asc, desc, ne } from "drizzle-orm";
import { BindersView } from "@/components/BindersView";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";
import { listMasterSets } from "@/lib/setCompletion";

export const dynamic = "force-dynamic";

export default function BindersPage() {
  const db = getDb();
  const allCollections = db.select().from(collections).orderBy(asc(collections.name)).all();
  const allCards = db
    .select()
    .from(cards)
    .where(ne(cards.status, "sold"))
    .orderBy(desc(cards.updatedAt))
    .all();
  const masterSets = listMasterSets(db);

  return (
    <BindersView
      initialCollections={allCollections}
      cards={allCards}
      initialMasterSets={masterSets}
    />
  );
}
