import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { parseJsonRequest, withAuth } from "@/lib/authContext";
import { fetchWithTimeout } from "@/lib/http";
import { parseDollarsToCents } from "@/lib/portfolio";
import { SCRYFALL_HEADERS } from "@/lib/scryfall";
import { ensureCatalogSetCached, searchCatalogCards } from "@/lib/setCatalog";
import {
  deleteMasterSet,
  listMasterSets,
  masterSetDeleteSchema,
  masterSetInputSchema,
  saveMasterSet,
  type MasterSetChecklistItem,
} from "@/lib/setCompletion";
import { getEffectiveSetting } from "@/lib/settings";
import { fetchTradingCardApiChecklist } from "@/lib/tradingcardapi";

const createSetRequestSchema = masterSetInputSchema.extend({
  fetchChecklist: z.boolean().optional(),
});

async function fetchScryfallChecklist(
  setCode: string
): Promise<{ setName?: string; checklist: MasterSetChecklistItem[] } | null> {
  const code = encodeURIComponent(setCode.trim().toLowerCase());
  const checklist: MasterSetChecklistItem[] = [];
  let nextUrl: string | null =
    `https://api.scryfall.com/cards/search?order=set&q=e%3A${code}&unique=prints`;
  let resolvedSetName: string | undefined;
  let pages = 0;

  while (nextUrl && pages < 5) {
    pages += 1;
    const res = await fetchWithTimeout(nextUrl, {
      headers: SCRYFALL_HEADERS,
      timeoutMs: 5000,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{
        name?: string;
        collector_number?: string;
        set_name?: string;
        prices?: { usd?: string | null; usd_foil?: string | null };
      }>;
      has_more?: boolean;
      next_page?: string;
    };
    for (const card of json.data ?? []) {
      if (!card.name) continue;
      if (!resolvedSetName && card.set_name) resolvedSetName = card.set_name;
      const usd = card.prices?.usd ?? card.prices?.usd_foil;
      checklist.push({
        number: card.collector_number,
        name: card.name,
        estimatedCents: usd ? parseDollarsToCents(usd) : undefined,
      });
    }
    nextUrl = json.has_more && json.next_page ? json.next_page : null;
  }

  return checklist.length > 0 ? { setName: resolvedSetName, checklist } : null;
}

async function fetchPokemonChecklist(
  setCode: string
): Promise<{ setName?: string; checklist: MasterSetChecklistItem[] } | null> {
  const code = encodeURIComponent(setCode.trim().toLowerCase());
  const res = await fetchWithTimeout(`https://api.tcgdex.net/v2/en/sets/${code}`, {
    headers: { Accept: "application/json" },
    timeoutMs: 5000,
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    name?: string;
    cards?: Array<{ localId?: string; name?: string }>;
  };
  const checklist: MasterSetChecklistItem[] = (json.cards ?? [])
    .filter((c): c is { localId?: string; name: string } => Boolean(c.name))
    .map((c) => ({ number: c.localId, name: c.name }));

  return checklist.length > 0 ? { setName: json.name, checklist } : null;
}

export const GET = withAuth(async (_req, userId) => {
  const db = getDb();
  return NextResponse.json({ masterSets: listMasterSets(db, userId) });
}, "api/sets");

export const POST = withAuth(async (req, userId) => {
  try {
    const jsonResult = await parseJsonRequest(req);
    if (!jsonResult.ok) return jsonResult.response;
    const parsed = createSetRequestSchema.safeParse(jsonResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid master set payload" },
        { status: 400 }
      );
    }

    const { fetchChecklist, ...input } = parsed.data;
    let checklist = input.checklist;
    let setName = input.setName;
    let targetCardCount = input.targetCardCount;

    const db = getDb();

    if (fetchChecklist && input.setCode && !checklist?.length) {
      try {
        let fetched: { setName?: string; checklist: MasterSetChecklistItem[] } | null = null;
        const catalogSetId = `${input.category}:${input.setCode.trim().toLowerCase()}`;
        const tcaKey = getEffectiveSetting(db, "tradingcardapi_api_key", userId).value;

        try {
          const cached = await ensureCatalogSetCached(db, catalogSetId, fetch, {
            tradingCardApiKey: tcaKey,
          });
          const cardsInSet = searchCatalogCards(db, { setId: cached.set.id, limit: 2000 });
          if (cardsInSet.length > 0) {
            fetched = {
              setName: cached.set.name,
              checklist: cardsInSet.map((c) => ({
                number: c.cardNumber,
                name: c.name,
                estimatedCents: c.marketValueCents > 0 ? c.marketValueCents : undefined,
              })),
            };
          }
        } catch {
          // Fall through to direct provider lookup when set is not yet in catalog_sets
        }

        if (!fetched) {
          if (input.category === "mtg") {
            fetched = await fetchScryfallChecklist(input.setCode);
          } else if (input.category === "pokemon") {
            fetched = await fetchPokemonChecklist(input.setCode);
          } else if (
            input.category === "baseball" ||
            input.category === "basketball" ||
            input.category === "football"
          ) {
            if (tcaKey.trim()) {
              const items = await fetchTradingCardApiChecklist(tcaKey, input.setCode);
              if (items.length > 0) {
                fetched = {
                  checklist: items.map((c) => ({ number: c.cardNumber, name: c.name })),
                };
              }
            }
          }
        }
        if (fetched) {
          checklist = fetched.checklist;
          targetCardCount = fetched.checklist.length;
          if (!setName && fetched.setName) setName = fetched.setName;
        }
      } catch {
        // Fallback gracefully to manual targetCardCount when external catalog is unreachable
      }
    }
    const { set, sets } = saveMasterSet(
      db,
      {
        ...input,
        setName,
        targetCardCount,
        checklist,
      },
      userId
    );

    return NextResponse.json({ masterSet: set, masterSets: sets }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}, "api/sets");

export const DELETE = withAuth(async (req: NextRequest, userId) => {
  try {
    const idFromQuery = req.nextUrl.searchParams.get("id");
    const rawBody = idFromQuery ? { id: idFromQuery } : await req.json().catch(() => ({}));
    const parsed = masterSetDeleteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Master set id is required" }, { status: 400 });
    }

    const db = getDb();
    const sets = deleteMasterSet(db, parsed.data.id, userId);
    return NextResponse.json({ masterSets: sets });
  } catch {
    return NextResponse.json({ error: "Failed to delete master set" }, { status: 400 });
  }
}, "api/sets");
