"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { formatCents } from "@/lib/portfolio";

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
  category: "mtg" | "pokemon";
  finish: string;
  onSelectMatch: (match: CatalogMatch, resolvedPriceCents: number) => void;
  onError: (message: string) => void;
}

const CATALOG_CONFIG = {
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
} as const;

export function CatalogSearchBox({
  category,
  finish,
  onSelectMatch,
  onError,
}: CatalogSearchBoxProps) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<CatalogMatch[]>([]);

  const cfg = CATALOG_CONFIG[category];

  async function handleSearch() {
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch(`${cfg.endpoint}?q=${encodeURIComponent(query.trim())}`);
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
      onError(err instanceof Error ? err.message : cfg.errorLabel);
    } finally {
      setSearching(false);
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
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
      <label className="mb-1.5 block text-xs font-medium text-amber-300">{cfg.label}</label>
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
          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
        />
        <button
          type="button"
          onClick={() => void handleSearch()}
          disabled={searching}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
        >
          <Search className="h-3.5 w-3.5" />
          {searching ? "..." : "Lookup"}
        </button>
      </div>
      {results.length > 0 && (
        <ul className="mt-2 max-h-40 divide-y divide-zinc-800 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900">
          {results.map((match) => (
            <li key={match.id}>
              <button
                type="button"
                onClick={() => handlePick(match)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-zinc-800"
              >
                <span>
                  <strong className="text-white">{match.name}</strong>{" "}
                  <span className="text-zinc-400">
                    — {match.setName} #{match.cardNumber}
                  </span>
                </span>
                <span className="font-medium text-amber-300">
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
