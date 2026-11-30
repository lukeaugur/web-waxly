import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { WaxlyDb } from "@/db";
import { appSettings, type CardRow } from "@/db/schema";
import { CATEGORIES, isOwnedCardStatus, type CardCategory } from "./validation";

export const MASTER_SETS_SETTING_KEY = "tracked_master_sets";

export const masterSetChecklistItemSchema = z.object({
  number: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1).max(160),
  estimatedCents: z.number().int().min(0).optional(),
});

export const masterSetInputSchema = z.object({
  category: z.enum(CATEGORIES),
  setName: z.string().trim().min(1, "Set name is required").max(120),
  setCode: z.string().trim().max(32).optional(),
  targetCardCount: z.number().int().min(1, "Target count must be at least 1").max(5000),
  checklist: z.array(masterSetChecklistItemSchema).max(2000).optional(),
});

export const masterSetDeleteSchema = z.object({
  id: z.string().trim().min(1),
});

export type SetCompletionCardInput = Pick<
  CardRow,
  | "category"
  | "setName"
  | "cardNumber"
  | "name"
  | "quantity"
  | "marketValueCents"
  | "costBasisCents"
  | "status"
>;

export interface MasterSetChecklistItem {
  number?: string;
  name: string;
  estimatedCents?: number;
}

export interface TrackedMasterSet {
  id: string;
  category: CardCategory;
  setName: string;
  setCode?: string;
  targetCardCount: number;
  checklist?: MasterSetChecklistItem[];
  updatedAt: number;
}

export interface SetCompletionResult {
  masterSet: TrackedMasterSet;
  ownedCount: number;
  targetCount: number;
  missingCount: number;
  completionPercent: number;
  ownedMarketCents: number;
  ownedCostCents: number;
  estimatedCostToCompleteCents: number;
  missingCards: MasterSetChecklistItem[];
}

export interface OwnedSetSummary {
  category: CardCategory;
  setName: string;
  uniqueCount: number;
  totalQty: number;
  marketCents: number;
}

function parseMasterSetsJson(raw: string | undefined): TrackedMasterSet[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TrackedMasterSet =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as TrackedMasterSet).id === "string" &&
        typeof (item as TrackedMasterSet).setName === "string" &&
        typeof (item as TrackedMasterSet).targetCardCount === "number"
    );
  } catch {
    return [];
  }
}

function writeMasterSets(db: WaxlyDb, sets: TrackedMasterSet[], userId: string = ""): void {
  const value = JSON.stringify(sets);
  db.insert(appSettings)
    .values({ userId, key: MASTER_SETS_SETTING_KEY, value, updatedAt: Date.now() })
    .onConflictDoUpdate({
      target: [appSettings.userId, appSettings.key],
      set: { value, updatedAt: Date.now() },
    })
    .run();
}

export function listMasterSets(db: WaxlyDb, userId: string = ""): TrackedMasterSet[] {
  const row = db
    .select()
    .from(appSettings)
    .where(and(eq(appSettings.userId, userId), eq(appSettings.key, MASTER_SETS_SETTING_KEY)))
    .get();
  return parseMasterSetsJson(row?.value).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveMasterSet(
  db: WaxlyDb,
  input: z.infer<typeof masterSetInputSchema>,
  userId: string = ""
): { set: TrackedMasterSet; sets: TrackedMasterSet[] } {
  const existing = listMasterSets(db, userId);
  const now = Date.now();
  const normalizedName = input.setName.trim().toLowerCase();
  const matchIdx = existing.findIndex(
    (s) => s.category === input.category && s.setName.trim().toLowerCase() === normalizedName
  );

  const saved: TrackedMasterSet = {
    id: matchIdx >= 0 ? existing[matchIdx].id : crypto.randomUUID(),
    category: input.category,
    setName: input.setName.trim(),
    setCode: input.setCode?.trim() || undefined,
    targetCardCount: input.targetCardCount,
    checklist: input.checklist,
    updatedAt: now,
  };

  const next =
    matchIdx >= 0
      ? existing.map((s, i) => (i === matchIdx ? saved : s))
      : [saved, ...existing];

  writeMasterSets(db, next, userId);
  return { set: saved, sets: next.sort((a, b) => b.updatedAt - a.updatedAt) };
}

export function deleteMasterSet(
  db: WaxlyDb,
  id: string,
  userId: string = ""
): TrackedMasterSet[] {
  const existing = listMasterSets(db, userId);
  const next = existing.filter((s) => s.id !== id);
  writeMasterSets(db, next, userId);
  return next;
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeNumber(num: string | null | undefined): string {
  if (!num) return "";
  return num.trim().toLowerCase().replace(/^0+/, "");
}

/** Computes completion percentage, missing cards, and estimated cost to complete a master set. */
export function computeSetCompletion(
  masterSet: TrackedMasterSet,
  cards: SetCompletionCardInput[]
): SetCompletionResult {
  const targetName = normalizeName(masterSet.setName);
  const activeOwned = cards.filter(
    (c) =>
      isOwnedCardStatus(c.status) &&
      c.category === masterSet.category &&
      normalizeName(c.setName) === targetName
  );

  const ownedMarketCents = activeOwned.reduce(
    (sum, c) => sum + c.marketValueCents * c.quantity,
    0
  );
  const ownedCostCents = activeOwned.reduce(
    (sum, c) => sum + c.costBasisCents * c.quantity,
    0
  );

  const ownedUniqueKeys = new Set<string>();
  const ownedNames = new Set<string>();
  const ownedNumbers = new Set<string>();
  let totalUnitValueCents = 0;

  for (const c of activeOwned) {
    const normName = normalizeName(c.name);
    const normNum = normalizeNumber(c.cardNumber);
    ownedNames.add(normName);
    if (normNum) ownedNumbers.add(normNum);
    const uniqueKey = normNum ? `#${normNum}` : normName;
    if (!ownedUniqueKeys.has(uniqueKey)) {
      ownedUniqueKeys.add(uniqueKey);
      totalUnitValueCents += c.marketValueCents;
    }
  }

  const avgUnitValueCents =
    ownedUniqueKeys.size > 0 ? Math.round(totalUnitValueCents / ownedUniqueKeys.size) : 0;

  if (masterSet.checklist && masterSet.checklist.length > 0) {
    const missingCards: MasterSetChecklistItem[] = [];
    let ownedChecklistCount = 0;

    for (const item of masterSet.checklist) {
      const itemNum = normalizeNumber(item.number);
      const itemName = normalizeName(item.name);
      const isOwned =
        (itemNum.length > 0 && ownedNumbers.has(itemNum)) || ownedNames.has(itemName);
      if (isOwned) {
        ownedChecklistCount += 1;
      } else {
        missingCards.push(item);
      }
    }

    const targetCount = masterSet.checklist.length;
    const missingCount = missingCards.length;
    const completionPercent = Math.min(
      100,
      Math.round((ownedChecklistCount / targetCount) * 100)
    );
    const estimatedCostToCompleteCents = missingCards.reduce(
      (sum, item) => sum + (item.estimatedCents ?? avgUnitValueCents),
      0
    );

    return {
      masterSet,
      ownedCount: ownedChecklistCount,
      targetCount,
      missingCount,
      completionPercent,
      ownedMarketCents,
      ownedCostCents,
      estimatedCostToCompleteCents,
      missingCards,
    };
  }

  const ownedCount = ownedUniqueKeys.size;
  const targetCount = masterSet.targetCardCount;
  const missingCount = Math.max(0, targetCount - ownedCount);
  const completionPercent = Math.min(100, Math.round((ownedCount / targetCount) * 100));

  return {
    masterSet,
    ownedCount,
    targetCount,
    missingCount,
    completionPercent,
    ownedMarketCents,
    ownedCostCents,
    estimatedCostToCompleteCents: missingCount * avgUnitValueCents,
    missingCards: [],
  };
}

/** Summarizes distinct active sets currently in inventory for quick master-set tracking. */
export function summarizeOwnedSets(cards: SetCompletionCardInput[]): OwnedSetSummary[] {
  const grouped = new Map<
    string,
    {
      category: CardCategory;
      setName: string;
      uniqueKeys: Set<string>;
      totalQty: number;
      marketCents: number;
    }
  >();

  for (const c of cards) {
    if (!isOwnedCardStatus(c.status) || !c.setName.trim()) continue;
    const key = `${c.category}::${normalizeName(c.setName)}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = {
        category: c.category,
        setName: c.setName.trim(),
        uniqueKeys: new Set(),
        totalQty: 0,
        marketCents: 0,
      };
      grouped.set(key, entry);
    }
    const normNum = normalizeNumber(c.cardNumber);
    entry.uniqueKeys.add(normNum ? `#${normNum}` : normalizeName(c.name));
    entry.totalQty += c.quantity;
    entry.marketCents += c.marketValueCents * c.quantity;
  }

  return Array.from(grouped.values())
    .map((g) => ({
      category: g.category,
      setName: g.setName,
      uniqueCount: g.uniqueKeys.size,
      totalQty: g.totalQty,
      marketCents: g.marketCents,
    }))
    .sort((a, b) => b.uniqueCount - a.uniqueCount || b.marketCents - a.marketCents);
}
