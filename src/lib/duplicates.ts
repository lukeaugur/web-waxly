export interface DuplicateCheckCard {
  id: string;
  collectionId: string | null;
  category: string;
  name: string;
  setName: string;
  cardNumber: string;
  condition: string;
  quantity: number;
}

export interface DuplicateCandidate {
  collectionId?: string | null;
  category: string;
  name: string;
  setName?: string;
  cardNumber?: string;
  condition?: string;
}

function norm(val: string | null | undefined): string {
  return (val ?? "").trim().toLowerCase();
}

export function buildCardIdentityKey(card: DuplicateCandidate): string {
  return [
    norm(card.category),
    norm(card.name),
    norm(card.setName),
    norm(card.cardNumber),
    norm(card.condition || "NM"),
    card.collectionId ?? "",
  ].join("|");
}

export function findMatchingCard<T extends DuplicateCheckCard>(
  candidate: DuplicateCandidate,
  existingCards: T[]
): T | null {
  const targetKey = buildCardIdentityKey(candidate);
  return existingCards.find((c) => buildCardIdentityKey(c) === targetKey) ?? null;
}
