"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Copy, Download, HeartPulse, Printer, Receipt, ShieldCheck, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CardRow, SaleRow } from "@/db/schema";
import { getCategoryLabel, parseCardAttributes } from "@/lib/cardConstants";
import { formatCents } from "@/lib/portfolio";
import { AppShell } from "./AppShell";
import { ReportsAnalyticsTabs } from "./reports/ReportsAnalyticsTabs";

interface ReportsViewProps {
  cards: CardRow[];
  sales: SaleRow[];
  collectionNamesById: Record<string, string>;
  purchasesByYear?: Record<number, number>;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const INSURANCE_THRESHOLDS = [
  { value: "0", label: "All owned cards" },
  { value: "2500", label: "$25+ per card" },
  { value: "5000", label: "$50+ per card" },
  { value: "10000", label: "$100+ per card" },
  { value: "50000", label: "$500+ per card" },
] as const;

export function ReportsView({
  cards,
  sales,
  collectionNamesById,
  purchasesByYear,
}: ReportsViewProps) {
  const currentYear = new Date().getUTCFullYear();
  const [selectedYear, setSelectedYear] = useState<string>(String(currentYear));
  const [insuranceMinCents, setInsuranceMinCents] = useState<string>("0");

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const s of sales) years.add(new Date(s.soldAt).getUTCFullYear());
    for (const c of cards) years.add(new Date(c.createdAt).getUTCFullYear());
    if (purchasesByYear) {
      for (const y of Object.keys(purchasesByYear)) {
        const parsed = Number.parseInt(y, 10);
        if (Number.isFinite(parsed)) years.add(parsed);
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [cards, sales, purchasesByYear, currentYear]);

  const cashFlowReport = useMemo(() => {
    const isAll = selectedYear === "all";
    const yearNum = Number.parseInt(selectedYear, 10);

    const matchingSales = isAll
      ? sales
      : sales.filter((s) => new Date(s.soldAt).getUTCFullYear() === yearNum);

    const purchasedCents = purchasesByYear
      ? isAll
        ? Object.values(purchasesByYear).reduce((sum, v) => sum + v, 0)
        : (purchasesByYear[yearNum] ?? 0)
      : (isAll
          ? cards
          : cards.filter((c) => new Date(c.createdAt).getUTCFullYear() === yearNum)
        ).reduce(
          (sum, c) => sum + Math.max(0, c.costBasisCents) * Math.max(0, c.quantity),
          0
        );
    const proceedsCents = matchingSales.reduce(
      (sum, s) => sum + Math.max(0, s.salePriceCents) * Math.max(0, s.quantity),
      0
    );
    const costSoldCents = matchingSales.reduce(
      (sum, s) => sum + Math.max(0, s.costBasisCents) * Math.max(0, s.quantity),
      0
    );
    const feesAndShipCents = matchingSales.reduce(
      (sum, s) => sum + Math.max(0, s.feesCents ?? 0) + Math.max(0, s.shippingCents ?? 0),
      0
    );
    const realizedPnlCents = proceedsCents - costSoldCents - feesAndShipCents;

    return {
      sales: matchingSales,
      purchasedCents,
      proceedsCents,
      costSoldCents,
      feesAndShipCents,
      realizedPnlCents,
    };
  }, [cards, sales, purchasesByYear, selectedYear]);

  const insuranceRows = useMemo(() => {
    const minCents = Number.parseInt(insuranceMinCents, 10) || 0;
    return cards
      .filter((c) => c.marketValueCents >= minCents)
      .map((c) => {
        const attrs = parseCardAttributes(c.attributes);
        const gradeCompany =
          c.gradeCompany ?? (typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : "");
        const gradeValue =
          c.gradeValue ?? (typeof attrs.gradeValue === "string" ? attrs.gradeValue : "");
        const certNumber = typeof attrs.certNumber === "string" ? attrs.certNumber : "";
        return {
          card: c,
          gradeLabel: gradeCompany && gradeValue ? `${gradeCompany} ${gradeValue}` : "",
          certNumber,
          location: c.collectionId ? (collectionNamesById[c.collectionId] ?? "—") : "Loose / Unassigned",
          totalCents: c.marketValueCents * Math.max(0, c.quantity),
        };
      });
  }, [cards, collectionNamesById, insuranceMinCents]);

  const insuranceTotalCents = useMemo(
    () => insuranceRows.reduce((sum, r) => sum + r.totalCents, 0),
    [insuranceRows]
  );

  function handleExportTaxCsv() {
    const suffix = selectedYear === "all" ? "all-time" : selectedYear;
    downloadCsvFile(
      `waxly-cashflow-${suffix}.csv`,
      ["Date", "Card", "Set", "Platform", "Qty", "Unit Price", "Proceeds", "Cost Basis", "Fees/Ship", "Realized P&L"],
      cashFlowReport.sales.map((s) => {
        const proceeds = s.salePriceCents * s.quantity;
        const cost = s.costBasisCents * s.quantity;
        const fees = (s.feesCents ?? 0) + (s.shippingCents ?? 0);
        return [
          new Date(s.soldAt).toISOString().slice(0, 10),
          s.cardName,
          s.setName,
          s.platform,
          s.quantity,
          (s.salePriceCents / 100).toFixed(2),
          (proceeds / 100).toFixed(2),
          (cost / 100).toFixed(2),
          (fees / 100).toFixed(2),
          ((proceeds - cost - fees) / 100).toFixed(2),
        ];
      })
    );
  }

  function handleExportInsuranceCsv() {
    downloadCsvFile(
      `waxly-insurance-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Card", "Category", "Set", "Card #", "Condition", "Grade", "Cert #", "Location", "Qty", "Unit Value", "Total Value"],
      insuranceRows.map((r) => [
        r.card.name,
        getCategoryLabel(r.card.category),
        r.card.setName,
        r.card.cardNumber,
        r.card.condition,
        r.gradeLabel,
        r.certNumber,
        r.location,
        r.card.quantity,
        (r.card.marketValueCents / 100).toFixed(2),
        (r.totalCents / 100).toFixed(2),
      ])
    );
  }

  return (
    <AppShell
      title="Reports"
      subtitle="Annual cash flow, tax summaries, and printable insurance reports"
      needsSetup={false}
    >
      <Tabs defaultValue="cashflow" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="cashflow" className="gap-1.5">
            <Receipt className="h-4 w-4" />
            Cash Flow &amp; Tax
          </TabsTrigger>
          <TabsTrigger value="insurance" className="gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            Insurance Report
          </TabsTrigger>
          <TabsTrigger value="roi" className="gap-1.5">
            <TrendingUp className="h-4 w-4" />
            ROI Scorecard
          </TabsTrigger>
          <TabsTrigger value="duplicates" className="gap-1.5">
            <Copy className="h-4 w-4" />
            Duplicates
          </TabsTrigger>
          <TabsTrigger value="health" className="gap-1.5">
            <HeartPulse className="h-4 w-4" />
            Vault Health
          </TabsTrigger>
        </TabsList>

        {/* Annual Cash Flow & Tax Summary */}
        <TabsContent value="cashflow" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="report-year" className="text-xs font-medium text-muted-foreground">
                Tax Year
              </label>
              <Select
                id="report-year"
                size="sm"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-36"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
                <option value="all">All Time</option>
              </Select>
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="h-8 gap-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={cashFlowReport.sales.length === 0}
                onClick={handleExportTaxCsv}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </div>
          </div>

          <section aria-label="Cash flow summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="py-3">
              <CardContent className="px-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Total Purchased
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
                  {formatCents(cashFlowReport.purchasedCents)}
                </p>
              </CardContent>
            </Card>
            <Card className="py-3">
              <CardContent className="px-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Sales Proceeds ({cashFlowReport.sales.length})
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
                  {formatCents(cashFlowReport.proceedsCents)}
                </p>
              </CardContent>
            </Card>
            <Card className="py-3">
              <CardContent className="px-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Sold Cost Basis
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
                  {formatCents(cashFlowReport.costSoldCents)}
                </p>
              </CardContent>
            </Card>
            <Card className="py-3">
              <CardContent className="px-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Net Realized P&amp;L
                </p>
                <p
                  className={`mt-0.5 text-lg font-bold tabular-nums ${
                    cashFlowReport.realizedPnlCents >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {cashFlowReport.realizedPnlCents >= 0 ? "+" : ""}
                  {formatCents(cashFlowReport.realizedPnlCents)}
                </p>
                {cashFlowReport.feesAndShipCents > 0 && (
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    Incl. -{formatCents(cashFlowReport.feesAndShipCents)} fees/ship
                  </p>
                )}
              </CardContent>
            </Card>
          </section>

          <Card className="overflow-hidden gap-0 py-0">
            {cashFlowReport.sales.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No sales recorded for {selectedYear === "all" ? "your vault yet" : selectedYear}.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Card</TableHead>
                    <TableHead className="hidden md:table-cell">Platform</TableHead>
                    <TableHead className="text-end">Qty</TableHead>
                    <TableHead className="text-end">Proceeds</TableHead>
                    <TableHead className="hidden text-end sm:table-cell">Cost</TableHead>
                    <TableHead className="text-end">Realized P&amp;L</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cashFlowReport.sales.map((s) => {
                    const proceeds = s.salePriceCents * s.quantity;
                    const cost = s.costBasisCents * s.quantity;
                    const fees = (s.feesCents ?? 0) + (s.shippingCents ?? 0);
                    const pnl = proceeds - cost - fees;
                    return (
                      <TableRow key={s.id}>
                        <TableCell className="text-xs tabular-nums text-muted-foreground">
                          {new Date(s.soldAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <span className="font-medium text-foreground">{s.cardName}</span>
                          {s.setName && (
                            <p className="text-xs text-muted-foreground">{s.setName}</p>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                          {s.platform || "—"}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{s.quantity}</TableCell>
                        <TableCell className="text-end tabular-nums">
                          {formatCents(proceeds)}
                        </TableCell>
                        <TableCell className="hidden text-end tabular-nums text-muted-foreground sm:table-cell">
                          {formatCents(cost)}
                        </TableCell>
                        <TableCell
                          className={`text-end font-semibold tabular-nums ${
                            pnl >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {pnl >= 0 ? "+" : ""}
                          {formatCents(pnl)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        {/* Insurance / Replacement Value Report */}
        <TabsContent value="insurance" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="insurance-threshold"
                className="text-xs font-medium text-muted-foreground"
              >
                Min Value
              </label>
              <Select
                id="insurance-threshold"
                size="sm"
                value={insuranceMinCents}
                onChange={(e) => setInsuranceMinCents(e.target.value)}
                className="w-40"
              >
                {INSURANCE_THRESHOLDS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
              <Badge variant="outline" className="tabular-nums text-xs">
                {insuranceRows.length.toLocaleString()} cards · {formatCents(insuranceTotalCents)}
              </Badge>
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="h-8 gap-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={insuranceRows.length === 0}
                onClick={handleExportInsuranceCsv}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </div>
          </div>

          <Card className="overflow-hidden gap-0 py-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2.5 text-xs">
              <span className="font-semibold text-foreground">
                Total Replacement Value: {formatCents(insuranceTotalCents)}
              </span>
              <span className="text-muted-foreground" suppressHydrationWarning>
                Snapshot date: {new Date().toLocaleDateString()}
              </span>
            </div>
            {insuranceRows.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No owned cards meet the selected value threshold.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Card</TableHead>
                    <TableHead className="hidden md:table-cell">Condition / Grade</TableHead>
                    <TableHead className="hidden lg:table-cell">Cert #</TableHead>
                    <TableHead className="hidden sm:table-cell">Location</TableHead>
                    <TableHead className="text-end">Qty</TableHead>
                    <TableHead className="text-end">Unit Value</TableHead>
                    <TableHead className="text-end">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {insuranceRows.slice(0, 250).map(({ card, gradeLabel, certNumber, location, totalCents }) => (
                    <TableRow key={card.id}>
                      <TableCell className="whitespace-normal">
                        <Link
                          href={`/collection?cardId=${encodeURIComponent(card.id)}`}
                          className="font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                        >
                          {card.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {getCategoryLabel(card.category)}
                          {card.setName ? ` • ${card.setName}` : ""}
                          {card.cardNumber ? ` #${card.cardNumber}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="hidden text-xs md:table-cell">
                        {card.condition}
                        {gradeLabel ? ` · ${gradeLabel}` : ""}
                      </TableCell>
                      <TableCell className="hidden text-xs tabular-nums text-muted-foreground lg:table-cell">
                        {certNumber || "—"}
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                        {location}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{card.quantity}</TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatCents(card.marketValueCents)}
                      </TableCell>
                      <TableCell className="text-end font-semibold tabular-nums">
                        {formatCents(totalCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {insuranceRows.length > 250 && (
              <p className="border-t border-border bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
                Showing top 250 of {insuranceRows.length.toLocaleString()} cards. Export CSV for the full itemized list.
              </p>
            )}
          </Card>
        </TabsContent>

        <ReportsAnalyticsTabs
          cards={cards}
          sales={sales}
          collectionNamesById={collectionNamesById}
        />
      </Tabs>
    </AppShell>
  );
}
