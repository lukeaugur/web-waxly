import { parseCardAttributes, type CardCategory } from "./validation";

export interface CompQueryInput {
  category: CardCategory;
  name: string;
  setName?: string;
  cardNumber?: string;
  year?: number | null;
  attributes?: string | Record<string, unknown>;
}

export function buildCardCompQuery(input: CompQueryInput): string {
  const attrs =
    typeof input.attributes === "string"
      ? parseCardAttributes(input.attributes)
      : input.attributes ?? {};

  const parts: string[] = [];

  if (input.year) parts.push(String(input.year));
  if (input.setName?.trim()) parts.push(input.setName.trim());
  if (input.name.trim()) parts.push(input.name.trim());
  if (input.cardNumber?.trim()) parts.push(`#${input.cardNumber.trim()}`);

  if (input.category === "mtg") {
    if (attrs.finish === "foil" || attrs.finish === "etched") {
      parts.push(String(attrs.finish));
    }
  } else {
    if (typeof attrs.subset === "string" && attrs.subset.trim()) {
      parts.push(attrs.subset.trim());
    }
    if (typeof attrs.variation === "string" && attrs.variation.trim()) {
      parts.push(attrs.variation.trim());
    }
    if (typeof attrs.parallel === "string" && attrs.parallel.trim()) {
      parts.push(attrs.parallel.trim());
    }
    if (typeof attrs.serialNumber === "string" && attrs.serialNumber.trim()) {
      const sn = attrs.serialNumber.trim();
      parts.push(sn.startsWith("/") ? sn : `/${sn}`);
    }
    if (attrs.isRookie) {
      parts.push("RC");
    }
    if (typeof attrs.gradeCompany === "string" && attrs.gradeCompany.trim()) {
      parts.push(
        `${attrs.gradeCompany.trim()} ${typeof attrs.gradeValue === "string" ? attrs.gradeValue.trim() : ""}`.trim()
      );
    }
  }

  return parts.join(" ").trim();
}

export function getEbaySoldUrl(query: string): string {
  const params = new URLSearchParams({
    _nkw: query,
    LH_Sold: "1",
    LH_Complete: "1",
  });
  return `https://www.ebay.com/sch/i.html?${params.toString()}`;
}
