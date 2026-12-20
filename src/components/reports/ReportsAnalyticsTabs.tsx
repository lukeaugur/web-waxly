"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import type { CardRow, SaleRow } from "@/db/schema";
import { getCategoryLabel } from "@/lib/cardConstants";
import { formatCents } from "@/lib/portfolio";
import {
  buildDuplicateReport,
  buildRoiScorecards,
  buildVaultHealthAudit,
  type HealthIssueKey,
  type RoiScorecardRow,
} from "@/lib/reportsAnalytics";

const ISSUE_LABELS: Record<HealthIssueKey, string> = {
  missing_image: "Missing Art",
  unknown_cost: "Unknown Cost",
  zero_market: "$0 Value",
  stale_sync: "Stale >30d",
};

function RoiTableSection({ title, rows }: { title: string; rows: RoiScorecardRow[] }) {
  return (
    <Card className="overflow-hidden gap-0 py-0">
      <div className="border-b border-border bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">No data yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Group</TableHead>
              <TableHead className="text-end">Cards</TableHead>
              <TableHead className="hidden text-end sm:table-cell">Cost Basis</TableHead>
              <TableHead className="text-end">Market Value</TableHead>
              <TableHead className="text-end">Unrealized %</TableHead>
              <TableHead className="text-end">Realized P&amp;L</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell className="font-medium text-foreground">{r.label}</TableCell>
                <TableCell className="text-end tabular-nums text-muted-foreground">
                  {r.totalQuantity.toLocaleString()}
                </TableCell>
                <TableCell className="hidden text-end tabular-nums text-muted-foreground sm:table-cell">
                  {formatCents(r.costBasisCents)}
                </TableCell>
                <TableCell className="text-end font-semibold tabular-nums">
                  {formatCents(r.marketValueCents)}
                </TableCell>
                <TableCell
                  className={`text-end tabular-nums ${
                    r.unrealizedPct === null
                      ? "text-muted-foreground"
                      : r.unrealizedPct >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {r.unrealizedPct === null
                    ? "—"
                    : `${r.unrealizedPct >= 0 ? "+" : ""}${r.unrealizedPct}%`}
                </TableCell>
                <TableCell
                  className={`text-end font-medium tabular-nums ${
                    r.realizedPnlCents === 0
                      ? "text-muted-foreground"
                      : r.realizedPnlCents > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {r.realizedPnlCents > 0 ? "+" : ""}
                  {formatCents(r.realizedPnlCents)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

interface ReportsAnalyticsTabsProps {
  cards: CardRow[];
  sales: SaleRow[];
  collectionNamesById: Record<string, string>;
}

/** Strategy ROI, Duplicates & Consolidation, and Vault Health Audit report tabs. */
export function ReportsAnalyticsTabs({
  cards,
  sales,
  collectionNamesById,
}: ReportsAnalyticsTabsProps) {
  const [healthFilter, setHealthFilter] = useState<HealthIssueKey | "all">("all");

  const scorecards = useMemo(
    () => buildRoiScorecards(cards, sales, collectionNamesById),
    [cards, sales, collectionNamesById]
  );

  const duplicates = useMemo(
    () => buildDuplicateReport(cards, collectionNamesById),
    [cards, collectionNamesById]
  );

  const health = useMemo(() => buildVaultHealthAudit(cards), [cards]);

  const filteredHealthRows = useMemo(
    () =>
      healthFilter === "all"
        ? health.rows
        : health.rows.filter((r) => r.issues.includes(healthFilter)),
    [health.rows, healthFilter]
  );

  const totalExcessCents = useMemo(
    () => duplicates.reduce((sum, d) => sum + d.excessValueCents, 0),
    [duplicates]
  );

  return (
    <>
      <TabsContent value="roi" className="space-y-4">
        <RoiTableSection title="By Game / Sport" rows={scorecards.byCategory} />
        <RoiTableSection title="By Binder / Vault" rows={scorecards.byBinder} />
        <RoiTableSection title="By Buy Thesis" rows={scorecards.byThesis} />
      </TabsContent>

      <TabsContent value="duplicates" className="space-y-4">
        <Card className="overflow-hidden gap-0 py-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2.5 text-xs">
            <span className="font-semibold text-foreground">
              {duplicates.length.toLocaleString()} duplicate card group
              {duplicates.length === 1 ? "" : "s"}
            </span>
            <span className="tabular-nums text-muted-foreground">
              Excess value (qty &gt; 1):{" "}
              <strong className="text-foreground">{formatCents(totalExcessCents)}</strong>
            </span>
          </div>
          {duplicates.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No duplicate cards detected across your vault.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Card</TableHead>
                  <TableHead className="hidden sm:table-cell">Locations</TableHead>
                  <TableHead className="text-end">Total Qty</TableHead>
                  <TableHead className="hidden text-end md:table-cell">Unit Value</TableHead>
                  <TableHead className="text-end">Excess Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {duplicates.slice(0, 150).map((d) => (
                  <TableRow key={d.key}>
                    <TableCell className="whitespace-normal">
                      <Link
                        href={`/collection?cardId=${encodeURIComponent(d.primaryCardId)}`}
                        className="font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                      >
                        {d.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {getCategoryLabel(d.category)}
                        {d.setName ? ` • ${d.setName}` : ""}
                        {d.cardNumber ? ` #${d.cardNumber}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="hidden max-w-[220px] whitespace-normal text-xs text-muted-foreground sm:table-cell">
                      {d.locations.join(", ")}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">×{d.totalQuantity}</TableCell>
                    <TableCell className="hidden text-end tabular-nums text-muted-foreground md:table-cell">
                      {formatCents(d.unitMarketValueCents)}
                    </TableCell>
                    <TableCell className="text-end font-semibold tabular-nums">
                      {formatCents(d.excessValueCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {duplicates.length > 150 && (
            <p className="border-t border-border bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
              Showing top 150 of {duplicates.length.toLocaleString()} duplicate groups by excess value.
            </p>
          )}
        </Card>
      </TabsContent>

      <TabsContent value="health" className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All Issues (${health.rows.length.toLocaleString()})` },
              { id: "missing_image", label: `Missing Art (${health.counts.missing_image.toLocaleString()})` },
              { id: "unknown_cost", label: `Unknown Cost (${health.counts.unknown_cost.toLocaleString()})` },
              { id: "zero_market", label: `$0 Value (${health.counts.zero_market.toLocaleString()})` },
              { id: "stale_sync", label: `Stale >30d (${health.counts.stale_sync.toLocaleString()})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              aria-pressed={healthFilter === pill.id}
              onClick={() => setHealthFilter(pill.id)}
              className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                healthFilter === pill.id
                  ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <Card className="overflow-hidden gap-0 py-0">
          {filteredHealthRows.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No cards match this vault health filter.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Card</TableHead>
                  <TableHead>Issues</TableHead>
                  <TableHead className="text-end">Market Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredHealthRows.slice(0, 150).map((row) => (
                  <TableRow key={row.cardId}>
                    <TableCell className="whitespace-normal">
                      <Link
                        href={`/collection?cardId=${encodeURIComponent(row.cardId)}`}
                        className="font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                      >
                        {row.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {getCategoryLabel(row.category)}
                        {row.setName ? ` • ${row.setName}` : ""}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {row.issues.map((issue) => (
                          <Badge key={issue} variant="outline" className="text-[10px]">
                            {ISSUE_LABELS[issue]}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {formatCents(row.marketValueCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {filteredHealthRows.length > 150 && (
            <p className="border-t border-border bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
              Showing first 150 of {filteredHealthRows.length.toLocaleString()} cards.
            </p>
          )}
        </Card>
      </TabsContent>
    </>
  );
}
