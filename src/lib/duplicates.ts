import { safeJsonParse } from "@/lib/format";

export interface DuplicateCheckCard {
  id: string;
  collectionId: string | null;
  category: string;
  name: string;
  setName: string;
  cardNumber: string;
  condition: string;
  quantity: number;
  gradeCompany?: string | null;
  gradeValue?: string | null;
  certNumber?: string | null;
  attributes?: string | Record<string, unknown> | null;
}

export interface DuplicateCandidate {
  collectionId?: string | null;
  category: string;
  name: string;
  setName?: string;
  cardNumber?: string;
  condition?: string;
  gradeCompany?: string | null;
  gradeValue?: string | null;
  certNumber?: string | null;
  attributes?: string | Record<string, unknown> | null;
}

function norm(val: string | null | undefined): string {
  return (val ?? "").trim().toLowerCase();
}

function readAttrObject(
  attributes: string | Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!attributes) return {};
  if (typeof attributes === "string") {
    const parsed = safeJsonParse<unknown>(attributes, null);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  }
  return attributes;
}

export function buildCardIdentityKey(card: DuplicateCandidate): string {
  const attrs = readAttrObject(card.attributes);
  const rawFinish = norm(typeof attrs.finish === "string" ? attrs.finish : "");
  const finish = rawFinish === "nonfoil" ? "" : rawFinish;
  const parallel = norm(typeof attrs.parallel === "string" ? attrs.parallel : "");
  const gradeCompany = norm(
    card.gradeCompany ?? (typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : "")
  );
  const gradeValue = norm(
    card.gradeValue ?? (typeof attrs.gradeValue === "string" ? attrs.gradeValue : "")
  );
  const certNumber = norm(
    card.certNumber ?? (typeof attrs.certNumber === "string" ? attrs.certNumber : "")
  );

  return [
    norm(card.category),
    norm(card.name),
    norm(card.setName),
    norm(card.cardNumber),
    norm(card.condition || "NM"),
    card.collectionId ?? "",
    finish,
    parallel,
    gradeCompany,
    gradeValue,
    certNumber,
  ].join("|");
}

/** Computes integer-cent weighted average unit cost when merging duplicate quantities. */
export function computeWeightedUnitCostCents(
  existingCostCents: number,
  existingQty: number,
  addedCostCents: number,
  addedQty: number
): number {
  const safeExistingQty = Math.max(0, existingQty);
  const safeAddedQty = Math.max(0, addedQty);
  const totalQty = safeExistingQty + safeAddedQty;
  if (totalQty <= 0) return Math.max(0, existingCostCents);
  const totalCost =
    Math.max(0, existingCostCents) * safeExistingQty + Math.max(0, addedCostCents) * safeAddedQty;
  return Math.round(totalCost / totalQty);
}

export function findMatchingCard<T extends DuplicateCheckCard>(
  candidate: DuplicateCandidate,
  existingCards: T[]
): T | null {
  const targetKey = buildCardIdentityKey(candidate);
  return existingCards.find((c) => buildCardIdentityKey(c) === targetKey) ?? null;
}
