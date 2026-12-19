"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { CatalogSetRow } from "@/db/schema";
import {
  CATEGORIES,
  getCategoryLabel,
  type CustomCategoryDef,
} from "@/lib/cardConstants";
import { formatSetTypeBadge, groupCatalogSets } from "@/lib/setBrowser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { SetChecklistPreview } from "./catalog/SetChecklistPreview";

/** Configuration panel for syncing set directories and installing local card checklists. */
export function SetCatalogManager() {
  const [sets, setSets] = useState<CatalogSetRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [installedCount, setInstalledCount] = useState(0);
  const [activeCategories, setActiveCategories] = useState<string[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategoryDef[]>([]);
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [previewSetId, setPreviewSetId] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [installedOnly, setInstalledOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "120", autoSync: "true" });
      if (category !== "all") params.set("category", category);
      if (query.trim()) params.set("q", query.trim());
      if (installedOnly) params.set("installedOnly", "true");

      const res = await fetch(`/api/catalog/sets?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          sets: CatalogSetRow[];
          totalCount: number;
          installedCount: number;
          activeCategories?: string[];
          customCategories?: CustomCategoryDef[];
        };
        setSets(data.sets);
        setTotalCount(data.totalCount);
        setInstalledCount(data.installedCount);
        if (Array.isArray(data.activeCategories)) {
          setActiveCategories(data.activeCategories);
        }
        if (Array.isArray(data.customCategories)) {
          setCustomCategories(data.customCategories);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [category, query, installedOnly]);

  useEffect(() => {
    const delayMs = query.trim() ? 150 : 0;
    const timer = setTimeout(() => {
      void loadSets();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [loadSets, query]);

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

  const filterCategories = useMemo(() => {
    if (activeCategories.length > 0) return activeCategories;
    return [...CATEGORIES, ...customCategories.map((c) => c.id)];
  }, [activeCategories, customCategories]);

  const sections = useMemo(
    () => groupCatalogSets(sets, { searchQuery: query }),
    [sets, query]
  );

  function renderSetRow(s: CatalogSetRow, isChild: boolean) {
    const typeBadge = formatSetTypeBadge(s.setType);
    const isPreviewing = previewSetId === s.id;
    return (
      <div key={s.id} className={isChild ? "border-t border-border/60 bg-card/30 pl-6" : ""}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-foreground">{s.name}</span>
              <span className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                {s.setCode}
              </span>
              <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {getCategoryLabel(s.category, customCategories)}
              </span>
              {typeBadge && (
                <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  {typeBadge}
                </span>
              )}
              {s.installed && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Cached
                </span>
              )}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {s.releaseYear ? `${s.releaseYear} • ` : ""}
              {s.brand ? `${s.brand} • ` : ""}
              {s.cardCount} cards
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {(s.cardCount > 0 || s.installed) && (
              <Button
                type="button"
                variant={isPreviewing ? "secondary" : "ghost"}
                size="xs"
                onClick={() => setPreviewSetId((prev) => (prev === s.id ? null : s.id))}
              >
                <Eye className="h-3 w-3" />
                {isPreviewing ? "Hide Cards" : "Preview Cards"}
              </Button>
            )}
            {!s.isCustom && (s.cardCount > 0 || s.installed) && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    `cache:${s.id}`,
                    { action: "cache", setId: s.id },
                    (d) => `Cached ${s.name} (${String(d.cardCount ?? 0)} cards).`
                  )
                }
              >
                {busyKey === `cache:${s.id}`
                  ? "Caching..."
                  : s.installed
                    ? "Re-fetch"
                    : "Cache Checklist"}
              </Button>
            )}
            {s.installed && (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleUninstall(s.id)}
                aria-label={`Clear cached ${s.name}`}
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {isPreviewing && (
          <SetChecklistPreview
            setId={s.id}
            setName={s.name}
            onLoaded={() => {
              if (!s.installed) void loadSets();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-4 w-4 text-amber-400" />
            Local Set Catalog &amp; Autofill
          </CardTitle>
          <CardDescription className="mt-1">
            Browse physical set directories and cache checklists locally for offline card-show
            autofill ({installedCount.toLocaleString()} cached / {totalCount.toLocaleString()} sets indexed).
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={busyKey !== null}
            onClick={() =>
              void runAction(
                "sync-directory",
                { action: "sync-directory" },
                (d) => `Synced ${String(d.syncedCount ?? 0)} catalog sets into directory.`
              )
            }
          >
            {busyKey === "sync-directory" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Refresh Directory
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busyKey !== null}
            onClick={() =>
              void runAction(
                "cache-owned",
                { action: "cache-owned" },
                (d) =>
                  `Cached ${String(d.installedCount ?? 0)} owned set(s)${
                    Number(d.failedCount ?? 0) > 0 ? ` (${String(d.failedCount)} failed)` : ""
                  }.`
              )
            }
          >
            {busyKey === "cache-owned" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Cache Owned Sets
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busyKey !== null || installedCount === 0}
            onClick={() =>
              void runAction(
                "refresh-cached",
                { action: "refresh-cached" },
                (d) => `Refreshed ${String(d.updatedSets ?? 0)} cached set(s).`
              )
            }
            className="border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            {busyKey === "refresh-cached" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Re-fetch Cached Sets
          </Button>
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

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter sets by name or code..."
          aria-label="Filter catalog sets"
          className="min-w-[200px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter catalog category"
          className="w-auto"
        >
          <option value="all">
            {activeCategories.length > 0 ? "All Active Games" : "All Categories"}
          </option>
          {filterCategories.map((c) => (
            <option key={c} value={c}>
              {getCategoryLabel(c, customCategories)}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-1.5 text-xs text-foreground/90">
          <input
            type="checkbox"
            checked={installedOnly}
            onChange={(e) => setInstalledOnly(e.target.checked)}
            className="h-4 w-4 rounded border-input bg-background accent-amber-400"
          />
          Cached only
        </label>
      </div>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading catalog sets...
        </div>
      ) : sets.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border bg-background px-4 py-6 text-center text-xs text-muted-foreground">
          No sets match this filter yet. Click{" "}
          <strong className="text-foreground/90">Refresh Directory</strong> or add a custom set.
        </div>
      ) : (
        <div className="mt-3 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
          {sections.map((section) => (
            <div
              key={section.key}
              className="overflow-hidden rounded-xl border border-border bg-background"
            >
              <div className="border-b border-border bg-card/60 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {section.label}
              </div>
              <div className="divide-y divide-border">
                {section.items.map(({ set: s, children, autoExpandChildren }) => {
                  const isExpanded = expandedParents[s.id] ?? autoExpandChildren;
                  return (
                    <div key={s.id}>
                      {renderSetRow(s, false)}
                      {children.length > 0 && (
                        <div className="border-t border-border/50 bg-muted/20 px-3.5 py-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedParents((prev) => ({
                                ...prev,
                                [s.id]: !isExpanded,
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline dark:text-amber-300"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                            {children.length} related (Promos / Subsets)
                          </button>
                        </div>
                      )}
                      {children.length > 0 && isExpanded && (
                        <div>{children.map((child) => renderSetRow(child, true))}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      </CardContent>
    </Card>
  );
}
