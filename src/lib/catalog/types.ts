import { z } from "zod";
import type { CatalogCardRow } from "@/db/schema";
import type { UniversalSetType } from "../categories";
import { categorySlugSchema } from "../validation";

export const customSetCardInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  cardNumber: z.string().trim().max(40).optional().default(""),
  year: z.number().int().min(1900).max(2100).nullable().optional(),
  rarity: z.string().trim().max(40).optional().default(""),
  marketValueCents: z.number().int().min(0).optional().default(0),
});

export const customSetInputSchema = z.object({
  category: categorySlugSchema,
  setCode: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1, "Set name is required").max(120),
  releaseYear: z.number().int().min(1900).max(2100).nullable().optional(),
  cards: z.array(customSetCardInputSchema).max(3000).optional().default([]),
});

export const setCatalogActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("sync-directory"),
    category: categorySlugSchema.optional(),
  }),
  z.object({
    action: z.literal("install"),
    setId: z.string().trim().min(1),
    forceRefresh: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("cache"),
    setId: z.string().trim().min(1),
    forceRefresh: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("update-installed"),
  }),
  z.object({
    action: z.literal("refresh-cached"),
  }),
  z.object({
    action: z.literal("install-owned"),
  }),
  z.object({
    action: z.literal("cache-owned"),
  }),
  z.object({
    action: z.literal("create-custom"),
    category: categorySlugSchema,
    setCode: z.string().trim().max(40).optional(),
    name: z.string().trim().min(1).max(120),
    releaseYear: z.number().int().min(1900).max(2100).nullable().optional(),
    cards: z.array(customSetCardInputSchema).max(3000).optional().default([]),
  }),
]);

export function slugifySetCode(name: string, releaseYear?: number | null): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  return releaseYear ? `${base}-${releaseYear}` : base || "custom-set";
}

export interface CatalogCardWithSet extends CatalogCardRow {
  setName: string;
  setCode: string;
  setReleaseYear: number | null;
}

export function parseReleaseYear(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const yr = Number.parseInt(dateStr.slice(0, 4), 10);
  return Number.isFinite(yr) && yr >= 1900 && yr <= 2100 ? yr : null;
}

export const DIRECTORY_STALE_MS = 7 * 24 * 60 * 60 * 1000;
export const FREE_DIRECTORY_CATEGORIES = ["mtg", "pokemon", "yugioh", "lorcana"] as const;

export function mapScryfallSetType(rawType?: string): UniversalSetType {
  switch (rawType) {
    case "core":
      return "flagship";
    case "promo":
      return "promo";
    case "commander":
    case "box":
    case "duel_deck":
    case "from_the_vault":
    case "spellbook":
    case "premium_deck":
    case "starter":
    case "archenemy":
    case "planechase":
      return "box_set";
    case "masterpiece":
    case "token":
    case "memorabilia":
      return "subset";
    default:
      return "expansion";
  }
}

export function inferSportsBrand(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("topps")) return "Topps";
  if (lower.includes("bowman")) return "Bowman";
  if (lower.includes("panini") || lower.includes("prizm") || lower.includes("select")) return "Panini";
  if (lower.includes("upper deck") || lower.includes("o-pee-chee")) return "Upper Deck";
  if (lower.includes("donruss") || lower.includes("optic")) return "Donruss";
  if (lower.includes("fleer")) return "Fleer";
  if (lower.includes("leaf")) return "Leaf";
  if (lower.includes("score")) return "Score";
  return "";
}

