"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Database, Download, Loader2, Plus, RefreshCw, ScanSearch, Trash2 } from "lucide-react";
import type { CatalogSetRow } from "@/db/schema";
import { runBackgroundJob } from "@/lib/pollJob";
import { CATEGORIES, CATEGORY_LABELS, type CardCategory } from "@/lib/validation";

function parseChecklistLines(raw: string): Array<{ cardNumber: string; name: string }> {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const commaIdx = line.indexOf(",");
      if (commaIdx > 0) {
        return {
          cardNumber: line.slice(0, commaIdx).trim().replace(/^#/, ""),
          name: line.slice(commaIdx + 1).trim(),
        };
      }
      const hashMatch = line.match(/^#?([a-zA-Z0-9-]+)\s+(.+)$/);
      if (hashMatch && line.startsWith("#")) {
        return { cardNumber: hashMatch[1], name: hashMatch[2].trim() };
      }
      return { cardNumber: "", name: line };
    })
    .filter((item) => item.name.length > 0);
}

/** Configuration panel for syncing set directories and installing local card checklists. */
export function SetCatalogManager() {
  const [sets, setSets] = useState<CatalogSetRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [installedCount, setInstalledCount] = useState(0);
  const [sportsDirectoryAvailable, setSportsDirectoryAvailable] = useState(false);
  const [pricerAvailable, setPricerAvailable] = useState(false);
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [installedOnly, setInstalledOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Custom / Sports set creator
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customCategory, setCustomCategory] = useState<CardCategory>("baseball");
  const [customName, setCustomName] = useState("");
  const [customYear, setCustomYear] = useState(String(new Date().getFullYear()));
  const [customChecklist, setCustomChecklist] = useState("");

  // Import via waxly-pricer (set search or checklist URL)
  const [showPricerImport, setShowPricerImport] = useState(false);
  const [pricerCategory, setPricerCategory] = useState<CardCategory>("basketball");
  const [pricerSearchQuery, setPricerSearchQuery] = useState("");
  const [pricerSearchResults, setPricerSearchResults] = useState<
    Array<{ name: string; url: string; source: string }>
  >([]);
  const [pricerUrl, setPricerUrl] = useState("");

  const loadSets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "60" });
      if (category !== "all") params.set("category", category);
      if (query.trim()) params.set("q", query.trim());
      if (installedOnly) params.set("installedOnly", "true");

      const res = await fetch(`/api/catalog/sets?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          sets: CatalogSetRow[];
          totalCount: number;
          installedCount: number;
          sportsDirectoryAvailable?: boolean;
          pricerAvailable?: boolean;
        };
        setSets(data.sets);
        setTotalCount(data.totalCount);
        setInstalledCount(data.installedCount);
        setSportsDirectoryAvailable(Boolean(data.sportsDirectoryAvailable));
        setPricerAvailable(Boolean(data.pricerAvailable));
      }
    } finally {
      setLoading(false);
    }
  }, [category, query, installedOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSets();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadSets]);

  async function runAction(key: string, payload: Record<string, unknown>, successText: (d: Record<string, unknown>) => string) {
    setBusyKey(key);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/catalog/sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Action failed");
      }
      setStatusMsg(successText(data));
      await loadSets();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUninstall(setId: string) {
    setBusyKey(`uninstall:${setId}`);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/catalog/sets?id=${encodeURIComponent(setId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to uninstall set");
      setStatusMsg("Set removed from local card cache.");
      await loadSets();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to uninstall set");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!customName.trim()) return;
    const yr = Number.parseInt(customYear, 10);
    const cards = parseChecklistLines(customChecklist);
    await runAction(
      "create-custom",
      {
        action: "create-custom",
        category: customCategory,
        name: customName.trim(),
        releaseYear: Number.isFinite(yr) ? yr : null,
        cards,
      },
      (d) => `Saved custom set with ${String(d.cardCount ?? 0)} cards.`
    );
    setCustomName("");
    setCustomChecklist("");
    setShowCustomForm(false);
  }

  async function handleSearchPricerSets() {
    if (!pricerSearchQuery.trim()) return;
    setBusyKey("pricer-search");
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/catalog/sets?pricerQuery=${encodeURIComponent(pricerSearchQuery.trim())}`
      );
      const data = (await res.json()) as {
        pricerSets?: Array<{ name: string; url: string; source: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to search sets via Pricer");
      setPricerSearchResults(data.pricerSets ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to search sets via Pricer");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleImportPricerUrl(urlToImport: string, nameOverride?: string) {
    if (!urlToImport.trim()) return;
    await runAction(
      "import-url",
      {
        action: "import-url",
        category: pricerCategory,
        url: urlToImport.trim(),
        name: nameOverride,
      },
      (d) =>
        `Imported ${(d.set as { name?: string } | undefined)?.name ?? "set"} (${String(
          d.cardCount ?? 0
        )} cards) into Waxly.`
    );
    setPricerUrl("");
    setPricerSearchResults([]);
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Database className="h-4 w-4 text-amber-400" />
            Local Set Catalog &amp; Autofill
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Sync set directories and install card checklists locally for instant set &amp; reprint
            autofill ({installedCount} installed / {totalCount} sets cached).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pricerAvailable && (
            <button
              type="button"
              onClick={() => setShowPricerImport((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 transition hover:bg-amber-400/20"
            >
              <Download className="h-3.5 w-3.5" />
              {showPricerImport ? "Close Pricer Import" : "Import Set via Pricer"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-input bg-background px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCustomForm ? "Close Custom Set" : "Add Custom / Sports Set"}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busyKey !== null}
          onClick={() =>
            void runAction(
              "sync-directory",
              { action: "sync-directory" },
              (d) => `Synced ${String(d.syncedCount ?? 0)} catalog sets into directory.`
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 transition hover:bg-amber-400/25 disabled:opacity-50"
        >
          {busyKey === "sync-directory" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {sportsDirectoryAvailable
            ? "Sync Set Directory (MTG, Pokémon & Sports)"
            : "Sync Set Directory (MTG & Pokémon)"}
        </button>

        <button
          type="button"
          disabled={busyKey !== null}
          onClick={() =>
            void runAction(
              "install-owned",
              { action: "install-owned" },
              (d) =>
                `Installed ${String(d.installedCount ?? 0)} owned set(s)${
                  Number(d.failedCount ?? 0) > 0 ? ` (${String(d.failedCount)} failed)` : ""
                }.`
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-input bg-background px-3.5 py-2 text-xs font-medium text-foreground transition hover:border-amber-400/40 hover:text-amber-700 dark:text-amber-300 disabled:opacity-50"
        >
          {busyKey === "install-owned" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          Install Owned Sets
        </button>

        <button
          type="button"
          disabled={busyKey !== null || installedCount === 0}
          onClick={() =>
            void runAction(
              "update-installed",
              { action: "update-installed" },
              (d) => `Updated ${String(d.updatedSets ?? 0)} installed set(s).`
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
        >
          {busyKey === "update-installed" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Update Installed Sets
        </button>

        <button
          type="button"
          disabled={busyKey !== null || installedCount === 0}
          onClick={async () => {
            setBusyKey("preindex-clip");
            setStatusMsg(null);
            setErrorMsg(null);
            try {
              const d = await runBackgroundJob<{
                indexed?: number;
                remaining?: number;
              }>("clip_preindex", { limit: 100 });
              setStatusMsg(
                `Indexed ${String(d.indexed ?? 0)} card artwork embedding(s) for CLIP (${String(d.remaining ?? 0)} remaining).`
              );
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : "CLIP pre-indexing failed");
            } finally {
              setBusyKey(null);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-input bg-background px-3.5 py-2 text-xs font-medium text-foreground transition hover:border-amber-400/40 hover:text-amber-700 dark:text-amber-300 disabled:opacity-50"
        >
          {busyKey === "preindex-clip" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ScanSearch className="h-3.5 w-3.5" />
          )}
          Pre-Index CLIP Visuals
        </button>
      </div>

      {statusMsg && (
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {showPricerImport && pricerAvailable && (
        <div className="mt-4 space-y-3 rounded-xl border border-amber-400/25 bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              Search or Import Set Checklist via waxly-pricer
            </span>
            <select
              aria-label="Pricer import category"
              value={pricerCategory}
              onChange={(e) => setPricerCategory(e.target.value as CardCategory)}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              value={pricerSearchQuery}
              onChange={(e) => setPricerSearchQuery(e.target.value)}
              placeholder="Search set (e.g. 2023 Panini Select)..."
              aria-label="Search sets via Pricer"
              className="min-w-[200px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
            />
            <button
              type="button"
              disabled={busyKey !== null || !pricerSearchQuery.trim()}
              onClick={() => void handleSearchPricerSets()}
              className="rounded-lg border border-input bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-amber-400/50 disabled:opacity-50"
            >
              {busyKey === "pricer-search" ? "Searching..." : "Search Sets"}
            </button>
          </div>

          {pricerSearchResults.length > 0 && (
            <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
              {pricerSearchResults.map((item) => (
                <li
                  key={item.url}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span className="truncate text-foreground">{item.name}</span>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleImportPricerUrl(item.url, item.name)}
                    className="shrink-0 rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    Import Set
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <input
              type="url"
              value={pricerUrl}
              onChange={(e) => setPricerUrl(e.target.value)}
              placeholder="Or paste checklist URL (https://...)..."
              aria-label="Checklist URL to import"
              className="min-w-[220px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
            />
            <button
              type="button"
              disabled={busyKey !== null || !pricerUrl.trim()}
              onClick={() => void handleImportPricerUrl(pricerUrl)}
              className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              Import URL
            </button>
          </div>
        </div>
      )}

      {showCustomForm && (
        <form
          onSubmit={(e) => void handleCreateCustom(e)}
          className="mt-4 space-y-3 rounded-xl border border-border bg-background p-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Category</label>
              <select
                aria-label="Custom set category"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as CardCategory)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Set Name *</label>
              <input
                required
                aria-label="Custom set name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Topps Chrome"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground/90">Release Year</label>
              <input
                type="number"
                aria-label="Custom set year"
                value={customYear}
                onChange={(e) => setCustomYear(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground/90">
              Checklist (optional — one per line: <code>#1, Shohei Ohtani</code> or card name)
            </label>
            <textarea
              rows={4}
              aria-label="Custom set checklist"
              value={customChecklist}
              onChange={(e) => setCustomChecklist(e.target.value)}
              placeholder={"1, Shohei Ohtani\n150, Paul Skenes"}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyKey !== null}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              Save Custom Set
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter sets by name or code..."
          aria-label="Filter catalog sets"
          className="min-w-[200px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter catalog category"
          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-foreground/90">
          <input
            type="checkbox"
            checked={installedOnly}
            onChange={(e) => setInstalledOnly(e.target.checked)}
            className="h-4 w-4 rounded border-input bg-background accent-amber-400"
          />
          Installed only
        </label>
      </div>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading catalog sets...
        </div>
      ) : sets.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border bg-background px-4 py-6 text-center text-xs text-muted-foreground">
          No sets in local directory yet. Click{" "}
          <strong className="text-foreground/90">Sync Set Directory</strong> or add a custom set.
        </div>
      ) : (
        <div className="mt-3 max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-background">
          {sets.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{s.name}</span>
                  <span className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                    {s.setCode}
                  </span>
                  <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {CATEGORY_LABELS[s.category]}
                  </span>
                  {s.installed && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Installed
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {s.releaseYear ? `${s.releaseYear} • ` : ""}
                  {s.cardCount} cards
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {!s.isCustom && (
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() =>
                      void runAction(
                        `install:${s.id}`,
                        { action: "install", setId: s.id },
                        (d) => `Installed ${s.name} (${String(d.cardCount ?? 0)} cards).`
                      )
                    }
                    className="rounded-lg border border-input bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition hover:border-amber-400/50 hover:text-amber-700 dark:text-amber-300 disabled:opacity-50"
                  >
                    {busyKey === `install:${s.id}`
                      ? "Installing..."
                      : s.installed
                        ? "Re-sync"
                        : "Install"}
                  </button>
                )}
                {s.installed && (
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleUninstall(s.id)}
                    aria-label={`Uninstall ${s.name}`}
                    className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
