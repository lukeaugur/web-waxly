"use client";

import { useState } from "react";
import Link from "next/link";
import { DollarSign, ExternalLink, Loader2, Search, X } from "lucide-react";
import type { CardRow, CollectionRow } from "@/db/schema";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { findMatchingCard } from "@/lib/duplicates";
import { formatCents, parseDollarsToCents } from "@/lib/portfolio";
import type { PokemonSearchMatch } from "@/lib/pokemonCatalog";
import type { ScannedCardDraft } from "@/lib/scanner";
import type { ScryfallSearchMatch } from "@/lib/scryfall";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import { buildTheCardApiQuery, type TheCardApiLookupResult } from "@/lib/thecardapi";
import {
  CARD_STATUS_LABELS,
  CARD_STATUSES,
  CATEGORIES,
  CONDITIONS,
  parseCardAttributes,
  type CardCategory,
  type CardCondition,
  type CardStatus,
} from "@/lib/validation";

interface AddEditCardModalProps {
  card: CardRow | null;
  initialDraft?: ScannedCardDraft | null;
  collections: CollectionRow[];
  existingCards?: CardRow[];
  onClose: () => void;
  onSaved: () => void;
}

export function AddEditCardModal({
  card,
  initialDraft,
  collections,
  existingCards = [],
  onClose,
  onSaved,
}: AddEditCardModalProps) {
  const attrs = card ? parseCardAttributes(card.attributes) : {};

  const [category, setCategory] = useState<CardCategory>(
    card?.category ?? initialDraft?.category ?? "mtg"
  );
  const [cardName, setCardName] = useState(card?.name ?? initialDraft?.name ?? "");
  const [setName, setSetName] = useState(card?.setName ?? initialDraft?.setName ?? "");
  const [cardNumber, setCardNumber] = useState(
    card?.cardNumber ?? initialDraft?.cardNumber ?? ""
  );
  const [year, setYear] = useState(
    card?.year ? String(card.year) : initialDraft?.year ? String(initialDraft.year) : ""
  );
  const [condition, setCondition] = useState<CardCondition>(
    card?.condition ?? initialDraft?.condition ?? "NM"
  );
  const [status, setStatus] = useState<CardStatus>(card?.status ?? "vaulted");
  const [quantity, setQuantity] = useState(String(card?.quantity ?? 1));
  const [costBasis, setCostBasis] = useState(
    card ? (card.costBasisCents / 100).toFixed(2) : "0.00"
  );
  const [marketValue, setMarketValue] = useState(
    card
      ? (card.marketValueCents / 100).toFixed(2)
      : initialDraft?.marketValueCents
        ? (initialDraft.marketValueCents / 100).toFixed(2)
        : "0.00"
  );
  const [collectionId, setCollectionId] = useState(card?.collectionId ?? "");
  const [notes, setNotes] = useState(card?.notes ?? initialDraft?.notes ?? "");

  // MTG specific
  const [finish, setFinish] = useState<string>(
    typeof attrs.finish === "string" ? attrs.finish : "nonfoil"
  );
  const [scryfallQuery, setScryfallQuery] = useState("");
  const [scryfallResults, setScryfallResults] = useState<ScryfallSearchMatch[]>([]);
  const [searchingScryfall, setSearchingScryfall] = useState(false);

  // Sports specific
  const [player, setPlayer] = useState(
    typeof attrs.player === "string" ? attrs.player : initialDraft?.player ?? ""
  );
  const [team, setTeam] = useState(
    typeof attrs.team === "string" ? attrs.team : initialDraft?.team ?? ""
  );
  const [parallel, setParallel] = useState(
    typeof attrs.parallel === "string" ? attrs.parallel : initialDraft?.parallel ?? ""
  );
  const [isRookie, setIsRookie] = useState(
    Boolean(attrs.isRookie ?? initialDraft?.isRookie)
  );
  const [gradeCompany, setGradeCompany] = useState(
    typeof attrs.gradeCompany === "string"
      ? attrs.gradeCompany
      : initialDraft?.gradeCompany ?? ""
  );
  const [gradeValue, setGradeValue] = useState(
    typeof attrs.gradeValue === "string" ? attrs.gradeValue : initialDraft?.gradeValue ?? ""
  );
  const [certNumber] = useState(
    typeof attrs.certNumber === "string" ? attrs.certNumber : initialDraft?.certNumber ?? ""
  );
  const [imageUrl, setImageUrl] = useState(
    typeof attrs.imageUrl === "string" ? attrs.imageUrl : ""
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<CardRow | null>(null);
  const [pokemonQuery, setPokemonQuery] = useState("");
  const [pokemonResults, setPokemonResults] = useState<PokemonSearchMatch[]>([]);
  const [searchingPokemon, setSearchingPokemon] = useState(false);
  const [lookingUpPrice, setLookingUpPrice] = useState(false);
  const [priceResult, setPriceResult] = useState<TheCardApiLookupResult | null>(null);
  const [priceLookupError, setPriceLookupError] = useState<{
    message: string;
    missingKey?: boolean;
  } | null>(null);

  async function handlePriceLookup() {
    const query = buildTheCardApiQuery({
      name: cardName,
      year: year.trim() ? Number(year.trim()) : null,
      setName,
      cardNumber,
    });
    if (!query) return;
    setLookingUpPrice(true);
    setPriceLookupError(null);
    setPriceResult(null);
    try {
      const res = await fetch(`/api/pricing/thecardapi?q=${encodeURIComponent(query)}`);
      const data = (await res.json()) as TheCardApiLookupResult & {
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        setPriceLookupError({
          message: data.error || "Price lookup failed",
          missingKey: data.code === "MISSING_API_KEY",
        });
        return;
      }
      setPriceResult(data);
    } catch {
      setPriceLookupError({ message: "Network error while fetching price." });
    } finally {
      setLookingUpPrice(false);
    }
  }

  async function handleScryfallSearch() {
    if (scryfallQuery.trim().length < 2) return;
    setSearchingScryfall(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/catalog/scryfall?q=${encodeURIComponent(scryfallQuery.trim())}`
      );
      const data = (await res.json()) as {
        results?: ScryfallSearchMatch[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Scryfall search failed");
      setScryfallResults(data.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scryfall search failed");
    } finally {
      setSearchingScryfall(false);
    }
  }

  function applyScryfallMatch(match: ScryfallSearchMatch) {
    setCardName(match.name);
    setSetName(match.setName);
    setCardNumber(match.cardNumber);
    setYear(match.year ? String(match.year) : "");
    const priceCents =
      finish === "foil"
        ? match.usdFoilCents ?? match.usdCents ?? 0
        : match.usdCents ?? match.usdFoilCents ?? 0;
    setMarketValue((priceCents / 100).toFixed(2));
    if (match.imageUrl) {
      setImageUrl(match.imageUrl);
    }
    setScryfallResults([]);
  }

  async function handlePokemonSearch() {
    if (pokemonQuery.trim().length < 2) return;
    setSearchingPokemon(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/catalog/pokemon?q=${encodeURIComponent(pokemonQuery.trim())}`
      );
      const data = (await res.json()) as {
        results?: PokemonSearchMatch[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Pokémon search failed");
      setPokemonResults(data.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pokémon search failed");
    } finally {
      setSearchingPokemon(false);
    }
  }

  function applyPokemonMatch(match: PokemonSearchMatch) {
    setCardName(match.name);
    setSetName(match.setName);
    setCardNumber(match.cardNumber);
    setYear(match.year ? String(match.year) : "");
    const priceCents =
      finish === "foil"
        ? match.usdFoilCents ?? match.usdCents ?? 0
        : match.usdCents ?? match.usdFoilCents ?? 0;
    setMarketValue((priceCents / 100).toFixed(2));
    if (match.imageUrl) {
      setImageUrl(match.imageUrl);
    }
    setPokemonResults([]);
  }

  async function saveCard(skipDuplicateCheck = false) {
    setError(null);

    if (!card && !skipDuplicateCheck && existingCards.length > 0) {
      const match = findMatchingCard(
        {
          collectionId: collectionId || null,
          category,
          name: cardName.trim(),
          setName: setName.trim(),
          cardNumber: cardNumber.trim(),
          condition,
        },
        existingCards
      );
      if (match) {
        setDuplicateMatch(match);
        return;
      }
    }

    setDuplicateMatch(null);
    setSaving(true);

    try {
      const attributes =
        category === "mtg" || category === "pokemon"
          ? {
              finish,
              ...(imageUrl ? { imageUrl } : {}),
            }
          : {
              ...(player.trim() ? { player: player.trim() } : {}),
              ...(team.trim() ? { team: team.trim() } : {}),
              ...(parallel.trim() ? { parallel: parallel.trim() } : {}),
              ...(isRookie ? { isRookie: true } : {}),
              ...(gradeCompany.trim() ? { gradeCompany: gradeCompany.trim() } : {}),
              ...(gradeValue.trim() ? { gradeValue: gradeValue.trim() } : {}),
              ...(certNumber.trim() ? { certNumber: certNumber.trim() } : {}),
              ...(imageUrl ? { imageUrl } : {}),
            };

      const payload = {
        collectionId: collectionId || null,
        category,
        name: cardName.trim(),
        setName: setName.trim(),
        cardNumber: cardNumber.trim(),
        year: year.trim() ? Number(year.trim()) : null,
        condition,
        status,
        quantity: Number(quantity) || 1,
        costBasisCents: parseDollarsToCents(costBasis),
        marketValueCents: parseDollarsToCents(marketValue),
        attributes,
        notes: notes.trim(),
      };

      const res = await fetch(card ? `/api/cards/${card.id}` : "/api/cards", {
        method: card ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to save card");
      }

      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save card");
    } finally {
      setSaving(false);
    }
  }

  async function handleMergeDuplicate() {
    if (!duplicateMatch) return;
    setSaving(true);
    setError(null);
    try {
      const addQty = Math.max(1, Number(quantity) || 1);
      const res = await fetch(`/api/cards/${duplicateMatch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: duplicateMatch.quantity + addQty,
          marketValueCents: parseDollarsToCents(marketValue),
        }),
      });
      if (!res.ok) throw new Error("Failed to merge duplicate card");
      setDuplicateMatch(null);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to merge duplicate card");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveCard(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={card ? "Edit Card" : "Add Card"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">
            {card ? "Edit Card" : "Add Card"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {duplicateMatch && (
          <div className="mb-4 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">
            <p className="font-medium">
              Matching card already in vault (Qty {duplicateMatch.quantity}). Merge quantity (+
              {Math.max(1, Number(quantity) || 1)}) or add as a separate row?
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleMergeDuplicate()}
                className="rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
              >
                Merge Quantity
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveCard(true)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
              >
                Add Separate
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {category === "pokemon" && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
              <label className="mb-1.5 block text-xs font-medium text-amber-300">
                Auto-fill from Pokémon TCG
              </label>
              <div className="flex gap-2">
                <input
                  value={pokemonQuery}
                  onChange={(e) => setPokemonQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handlePokemonSearch();
                    }
                  }}
                  placeholder="Search Pokémon card name (e.g. Charizard)..."
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => void handlePokemonSearch()}
                  disabled={searchingPokemon}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {searchingPokemon ? "..." : "Lookup"}
                </button>
              </div>
              {pokemonResults.length > 0 && (
                <ul className="mt-2 max-h-40 divide-y divide-zinc-800 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900">
                  {pokemonResults.map((match) => (
                    <li key={match.pokemonId}>
                      <button
                        type="button"
                        onClick={() => applyPokemonMatch(match)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-zinc-800"
                      >
                        <span>
                          <strong className="text-white">{match.name}</strong>{" "}
                          <span className="text-zinc-400">
                            — {match.setName} #{match.cardNumber}
                          </span>
                        </span>
                        <span className="font-medium text-amber-300">
                          {match.usdCents !== null ? formatCents(match.usdCents) : "—"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CardCategory)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === "mtg"
                      ? "Magic: The Gathering"
                      : c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Collection / Binder
              </label>
              <select
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="">Unassigned</option>
                {collections.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {category === "mtg" && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
              <label className="mb-1.5 block text-xs font-medium text-amber-300">
                Auto-fill from Scryfall (MTG)
              </label>
              <div className="flex gap-2">
                <input
                  value={scryfallQuery}
                  onChange={(e) => setScryfallQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleScryfallSearch();
                    }
                  }}
                  placeholder="Search Magic card name (e.g. Black Lotus)..."
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => void handleScryfallSearch()}
                  disabled={searchingScryfall}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {searchingScryfall ? "..." : "Lookup"}
                </button>
              </div>
              {scryfallResults.length > 0 && (
                <ul className="mt-2 max-h-40 divide-y divide-zinc-800 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900">
                  {scryfallResults.map((match) => (
                    <li key={match.scryfallId}>
                      <button
                        type="button"
                        onClick={() => applyScryfallMatch(match)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-zinc-800"
                      >
                        <span>
                          <strong className="text-white">{match.name}</strong>{" "}
                          <span className="text-zinc-400">
                            — {match.setName} #{match.cardNumber}
                          </span>
                        </span>
                        <span className="font-medium text-emerald-400">
                          {match.usdCents !== null
                            ? `$${(match.usdCents / 100).toFixed(2)}`
                            : "N/A"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">
              Card Name *
            </label>
            <input
              required
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              placeholder={category === "mtg" ? "Sheoldred, the Apocalypse" : "Shohei Ohtani"}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-300">Set</label>
              <input
                value={setName}
                onChange={(e) => setSetName(e.target.value)}
                placeholder={category === "mtg" ? "Dominaria United" : "Topps Update"}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Year</label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2023"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Card #</label>
              <input
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="107"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as CardCondition)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CardStatus)}
                aria-label="Status"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                {CARD_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {CARD_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Qty</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          {category === "pokemon" && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
              <label className="mb-1.5 block text-xs font-medium text-amber-300">
                Auto-fill from Pokémon TCG
              </label>
              <div className="flex gap-2">
                <input
                  value={pokemonQuery}
                  onChange={(e) => setPokemonQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handlePokemonSearch();
                    }
                  }}
                  placeholder="Search Pokémon card name (e.g. Charizard)..."
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => void handlePokemonSearch()}
                  disabled={searchingPokemon}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {searchingPokemon ? "..." : "Lookup"}
                </button>
              </div>
              {pokemonResults.length > 0 && (
                <ul className="mt-2 max-h-40 divide-y divide-zinc-800 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900">
                  {pokemonResults.map((match) => (
                    <li key={match.pokemonId}>
                      <button
                        type="button"
                        onClick={() => applyPokemonMatch(match)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-zinc-800"
                      >
                        <span>
                          <strong className="text-white">{match.name}</strong>{" "}
                          <span className="text-zinc-400">
                            — {match.setName} #{match.cardNumber}
                          </span>
                        </span>
                        <span className="font-medium text-amber-300">
                          {match.usdCents !== null ? formatCents(match.usdCents) : "—"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Cost Basis ($)
              </label>
              <input
                value={costBasis}
                onChange={(e) => setCostBasis(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-zinc-300">
                  Market Value ($)
                </label>
                {cardName.trim() && (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handlePriceLookup()}
                      disabled={lookingUpPrice}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 disabled:opacity-50"
                    >
                      {lookingUpPrice ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <DollarSign className="h-3 w-3" />
                      )}
                      Lookup Price
                    </button>
                    <a
                      href={getEbaySoldUrl(
                        buildCardCompQuery({
                          category,
                          name: cardName,
                          setName,
                          cardNumber,
                          year: year.trim() ? Number(year.trim()) : null,
                          attributes:
                            category === "mtg"
                              ? { finish }
                              : { parallel, isRookie, gradeCompany, gradeValue },
                        })
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200"
                    >
                      eBay Sold
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
              <input
                value={marketValue}
                onChange={(e) => setMarketValue(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          {priceLookupError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              <span>{priceLookupError.message}</span>
              {priceLookupError.missingKey && (
                <Link
                  href="/settings"
                  onClick={onClose}
                  className="font-semibold text-amber-300 underline hover:text-amber-200"
                >
                  Open Configuration →
                </Link>
              )}
            </div>
          )}

          {priceResult && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-emerald-300">
                    The Card API ({priceResult.summary.sampleCount} sales):
                  </span>{" "}
                  {priceResult.summary.sampleCount > 0 ? (
                    <span className="text-zinc-200">
                      Median{" "}
                      <strong className="text-white">
                        {formatCents(priceResult.summary.medianCents)}
                      </strong>{" "}
                      • Range {formatCents(priceResult.summary.lowCents)}–
                      {formatCents(priceResult.summary.highCents)}
                    </span>
                  ) : (
                    <span className="text-zinc-400">No recent sales found for &ldquo;{priceResult.query}&rdquo;.</span>
                  )}
                </div>
                {priceResult.summary.medianCents > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setMarketValue((priceResult.summary.medianCents / 100).toFixed(2))
                    }
                    className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300 transition hover:bg-emerald-500/30"
                  >
                    Apply Median ({formatCents(priceResult.summary.medianCents)})
                  </button>
                )}
              </div>
            </div>
          )}

          {card && (() => {
            const syncInfo = getPriceSyncDisplay(card.lastPriceSyncAt, card.lastPriceSyncStatus);
            const toneClasses =
              syncInfo.tone === "emerald"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : syncInfo.tone === "amber"
                  ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
                  : syncInfo.tone === "rose"
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-400";
            return (
              <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${toneClasses}`}>
                <span className="font-medium">{syncInfo.detailText}</span>
                <span className="rounded-md border border-current/25 px-2 py-0.5 text-[11px] font-semibold">
                  {syncInfo.badgeText}
                </span>
              </div>
            );
          })()}

          {category === "mtg" || category === "pokemon" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Finish</label>
              <select
                value={finish}
                onChange={(e) => setFinish(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="nonfoil">Nonfoil</option>
                <option value="foil">Foil</option>
                <option value="etched">Etched Foil</option>
              </select>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-3">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Sports Details
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={player}
                  onChange={(e) => setPlayer(e.target.value)}
                  placeholder="Player"
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
                <input
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                  placeholder="Team"
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
                <input
                  value={parallel}
                  onChange={(e) => setParallel(e.target.value)}
                  placeholder="Parallel (e.g. Silver Prizm)"
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
                <label className="flex items-center gap-2 text-sm text-zinc-300">
                  <input
                    type="checkbox"
                    checked={isRookie}
                    onChange={(e) => setIsRookie(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-700 bg-zinc-950"
                  />
                  Rookie Card (RC)
                </label>
                <input
                  value={gradeCompany}
                  onChange={(e) => setGradeCompany(e.target.value)}
                  placeholder="Grade Co. (PSA, BGS)"
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
                <input
                  value={gradeValue}
                  onChange={(e) => setGradeValue(e.target.value)}
                  placeholder="Grade (e.g. 10, 9.5)"
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {saving ? "Saving..." : card ? "Save Changes" : "Add Card"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
