import { asc, desc } from "drizzle-orm";
import { WaxlyDashboard } from "@/components/WaxlyDashboard";
import { getDb } from "@/db";
import { cards, collections } from "@/db/schema";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const allCards = db.select().from(cards).orderBy(desc(cards.updatedAt)).all();
  const allCollections = db.select().from(collections).orderBy(asc(collections.name)).all();

  return <WaxlyDashboard initialCards={allCards} collections={allCollections} />;
}
