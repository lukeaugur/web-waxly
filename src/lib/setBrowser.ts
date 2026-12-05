import type { CatalogSetRow } from "@/db/schema";
import { isSportsCategory } from "./categories";

export interface GroupedCatalogSet {
  set: CatalogSetRow;
  children: CatalogSetRow[];
  autoExpandChildren: boolean;
}

export interface SetBrowserSection {
  key: string;
  label: string;
  maxYear: number;
  items: GroupedCatalogSet[];
}

export function formatSetTypeBadge(setType: string | null | undefined): string | null {
  switch (setType) {
    case "promo":
      return "Promo";
    case "box_set":
      return "Box Set";
    case "subset":
      return "Subset";
    case "flagship":
      return "Flagship";
    case "custom":
      return "Custom";
    default:
      return null;
  }
}

function getSectionMeta(set: CatalogSetRow): { key: string; label: string } {
  if (isSportsCategory(set.category)) {
    const yearPart = set.releaseYear ? String(set.releaseYear) : "Undated";
    const brandPart = set.brand?.trim() || "Sports";
    return {
      key: `sports:${yearPart}:${brandPart.toLowerCase()}`,
      label: `${yearPart} • ${brandPart}`,
    };
  }

  const era = set.eraOrSeries?.trim();
  if (era) {
    return {
      key: `era:${set.category}:${era.toLowerCase()}`,
      label: era,
    };
  }

  const yearLabel = set.releaseYear ? String(set.releaseYear) : "Other Releases";
  return {
    key: `year:${yearLabel}`,
    label: yearLabel,
  };
}

/**
 * Groups catalog sets by industry-standard sections (Year -> Brand for Sports; Era/Year for TCGs)
 * and nests child promos/subsets/box sets under their parent set via `parentSetCode`.
 */
export function groupCatalogSets(
  sets: CatalogSetRow[],
  options?: { searchQuery?: string }
): SetBrowserSection[] {
  const query = options?.searchQuery?.trim().toLowerCase() ?? "";
  const byCategoryAndCode = new Map<string, CatalogSetRow>();
  for (const s of sets) {
    byCategoryAndCode.set(`${s.category}:${s.setCode.toLowerCase()}`, s);
  }

  const childrenByParentId = new Map<string, CatalogSetRow[]>();
  const topLevelSets: CatalogSetRow[] = [];

  for (const s of sets) {
    const parentCode = s.parentSetCode?.trim().toLowerCase();
    if (parentCode) {
      const parent = byCategoryAndCode.get(`${s.category}:${parentCode}`);
      if (parent && parent.id !== s.id) {
        const list = childrenByParentId.get(parent.id) ?? [];
        list.push(s);
        childrenByParentId.set(parent.id, list);
        continue;
      }
    }
    topLevelSets.push(s);
  }

  const sectionsMap = new Map<string, SetBrowserSection>();

  for (const s of topLevelSets) {
    const meta = getSectionMeta(s);
    const children = (childrenByParentId.get(s.id) ?? []).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const childMatchesQuery =
      query.length > 0 &&
      children.some(
        (c) =>
          c.name.toLowerCase().includes(query) || c.setCode.toLowerCase().includes(query)
      );

    let section = sectionsMap.get(meta.key);
    if (!section) {
      section = {
        key: meta.key,
        label: meta.label,
        maxYear: s.releaseYear ?? 0,
        items: [],
      };
      sectionsMap.set(meta.key, section);
    }
    if ((s.releaseYear ?? 0) > section.maxYear) {
      section.maxYear = s.releaseYear ?? 0;
    }
    section.items.push({
      set: s,
      children,
      autoExpandChildren: childMatchesQuery,
    });
  }

  return Array.from(sectionsMap.values()).sort((a, b) => {
    if (b.maxYear !== a.maxYear) return b.maxYear - a.maxYear;
    return a.label.localeCompare(b.label);
  });
}
