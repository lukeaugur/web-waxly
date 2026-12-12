"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { formatCents } from "@/lib/portfolio";
import type { TheCardApiLookupResult } from "@/lib/thecardapi";
import type { CardCategory } from "@/lib/cardConstants";
import { Button } from "@/components/ui/button";

export interface CatalogMatch {
  id: string;
  name: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  imageUrl: string | null;
  usdCents: number | null;
  usdFoilCents: number | null;
}

interface CatalogSearchBoxProps {
  category: CardCategory;
  finish: string;
  onSelectMatch: (match: CatalogMatch, resolvedPriceCents: number) => void;
  onError: (message: string) => void;
}

const CATALOG_CONFIG: Record<
  CardCategory,
  { label: string; placeholder: string; endpoint: string; errorLabel: string }
> = {
  mtg: {
    label: "Auto-fill from Scryfall (MTG)",
    placeholder: "Search Magic card name (e.g. Black Lotus)...",
    endpoint: "/api/catalog/scryfall",
    errorLabel: "Scryfall search failed",
  },
  pokemon: {
    label: "Auto-fill from Pokémon TCG",
    placeholder: "Search Pokémon card name (e.g. Charizard)...",
    endpoint: "/api/catalog/pokemon",
    errorLabel: "Pokémon search failed",
  },
  baseball: {
    label: "Auto-fill from TheCardAPI (Baseball)",
    placeholder: "Search baseball card (e.g. 2024 Topps Chrome Ohtani)...",
    endpoint: "/api/pricing/thecardapi",
    errorLabel: "TheCardAPI search failed",
  },
  basketball: {
    label: "Auto-fill from TheCardAPI (Basketball)",
    placeholder: "Search basketball card (e.g. 2023 Prizm Wembanyama)...",
    endpoint: "/api/pricing/thecardapi",
    errorLabel: "TheCardAPI search failed",
  },
  football: {
    label: "Auto-fill from TheCardAPI (Football)",
    placeholder: "Search football card (e.g. 2024 Prizm Jayden Daniels)...",
    endpoint: "/api/pricing/thecardapi",
    errorLabel: "TheCardAPI search failed",
  },
};

function parseSportsSaleTitle(title: string): {
  year: number | null;
  cardNumber: string;
} {
  const yearMatch = title.match(/\b(19\d{2}|20\d{2})\b/);
  const numMatch = title.match(/#([A-Za-z0-9-]+)/);
  return {
    year: yearMatch ? Number.parseInt(yearMatch[1], 10) : null,
    cardNumber: numMatch ? numMatch[1] : "",
  };
}

export function CatalogSearchBox({
  category,
  finish,
  onSelectMatch,
  onError,
}: CatalogSearchBoxProps) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<CatalogMatch[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const cfg = CATALOG_CONFIG[category];

  async function handleSearch() {
    if (query.trim().length < 2) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    try {
      const res = await fetch(`${cfg.endpoint}?q=${encodeURIComponent(query.trim())}`, {
        signal: controller.signal,
      });
      if (cfg.endpoint === "/api/pricing/thecardapi") {
        const data = (await res.json()) as Partial<TheCardApiLookupResult> & { error?: string };
        if (!res.ok) throw new Error(data.error || cfg.errorLabel);
        const sales = data.sales ?? [];
        const mapped: CatalogMatch[] = sales.slice(0, 10).map((s, idx) => {
          const parsed = parseSportsSaleTitle(s.title);
          return {
            id: s.id || `tca-${idx}`,
            name: s.title,
            setName: s.platform ? `${s.platform} comp` : "",
            cardNumber: parsed.cardNumber,
            year: parsed.year,
            imageUrl: s.imageUrl ?? null,
            usdCents: s.priceCents,
            usdFoilCents: null,
          };
        });
        setResults(mapped);
        return;
      }

      const data = (await res.json()) as {
        results?: Array<{
          scryfallId?: string;
          pokemonId?: string;
          name: string;
          setName: string;
          cardNumber: string;
          year: number | null;
          imageUrl: string | null;
          usdCents: number | null;
          usdFoilCents: number | null;
        }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || cfg.errorLabel);
      const mapped: CatalogMatch[] = (data.results ?? []).map((r, idx) => ({
        id: r.scryfallId ?? r.pokemonId ?? `${r.name}-${idx}`,
        name: r.name,
        setName: r.setName,
        cardNumber: r.cardNumber,
        year: r.year,
        imageUrl: r.imageUrl,
        usdCents: r.usdCents,
        usdFoilCents: r.usdFoilCents,
      }));
      setResults(mapped);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      onError(err instanceof Error ? err.message : cfg.errorLabel);
    } finally {
      if (abortRef.current === controller) {
        setSearching(false);
      }
    }
  }

  function handlePick(match: CatalogMatch) {
    const priceCents =
      finish === "foil"
        ? match.usdFoilCents ?? match.usdCents ?? 0
        : match.usdCents ?? match.usdFoilCents ?? 0;
    onSelectMatch(match, priceCents);
    setResults([]);
  }

  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <label className="mb-1.5 block text-xs font-medium text-amber-700 dark:text-amber-300">{cfg.label}</label>
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSearch();
            }
          }}
          placeholder={cfg.placeholder}
          className="flex-1 rounded-lg border border-input bg-background px-3 py-1.5 text-base text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => void handleSearch()}
          disabled={searching}
        >
          <Search className="h-3.5 w-3.5" />
          {searching ? "..." : "Lookup"}
        </Button>
      </div>
      {results.length > 0 && (
        <ul className="mt-2 max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
          {results.map((match) => (
            <li key={match.id}>
              <button
                type="button"
                onClick={() => handlePick(match)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-muted"
              >
                <span>
                  <strong className="text-foreground">{match.name}</strong>{" "}
                  <span className="text-muted-foreground">
                    — {match.setName} #{match.cardNumber}
                  </span>
                </span>
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  {match.usdCents !== null
                    ? formatCents(match.usdCents)
                    : match.usdFoilCents !== null
                      ? formatCents(match.usdFoilCents)
                      : "—"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
