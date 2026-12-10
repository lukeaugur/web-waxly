"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { SaleRow } from "@/db/schema";
import { getCategoryLabel } from "@/lib/categories";
import { formatCents, type SalesSummary } from "@/lib/portfolio";
import { CARD_STATUS_LABELS, type CardStatus } from "@/lib/validation";
import { AppShell } from "./AppShell";
import { CollectionPaginationBar } from "./CollectionPaginationBar";
import { SalesLedgerPanel } from "./SalesLedgerPanel";

export interface PurchaseRecord {
  id: string;
  name: string;
  setName: string;
  category: string;
  status: CardStatus;
  quantity: number;
  costBasisCents: number;
  marketValueCents: number;
  createdAt: number;
}

interface TransactionsViewProps {
  initialSales: SaleRow[];
  initialSalesSummary: SalesSummary;
  purchases: PurchaseRecord[];
  totalPurchasedCostCents: number;
  totalPurchasedQty: number;
}

type TransactionTab = "all" | "sales" | "purchases";

interface UnifiedActivityRow {
  key: string;
  cardId: string | null;
  type: "purchase" | "sale";
  cardName: string;
  setName: string;
  detail: string;
  quantity: number;
  amountCents: number;
  pnlCents: number | null;
  timestamp: number;
}

export function TransactionsView({
  initialSales,
  initialSalesSummary,
  purchases,
  totalPurchasedCostCents,
  totalPurchasedQty,
}: TransactionsViewProps) {
  const [sales, setSales] = useState<SaleRow[]>(initialSales);
  const [salesSummary, setSalesSummary] = useState<SalesSummary>(initialSalesSummary);
  const [loadingSales, setLoadingSales] = useState(false);
  const [tab, setTab] = useState<TransactionTab>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  async function refreshSales() {
    setLoadingSales(true);
    try {
      const res = await fetch("/api/sales");
      if (res.ok) {
        const data = (await res.json()) as { sales: SaleRow[]; summary: SalesSummary };
        setSales(data.sales);
        setSalesSummary(data.summary);
      }
    } finally {
      setLoadingSales(false);
    }
  }

  async function handleDeleteSale(saleId: string) {
    const res = await fetch(`/api/sales/${saleId}`, { method: "DELETE" });
    if (res.ok) {
      await refreshSales();
    }
  }

  const query = search.trim().toLowerCase();

  const filteredSales = useMemo(() => {
    if (!query) return sales;
    return sales.filter((s) =>
      `${s.cardName} ${s.setName} ${s.platform}`.toLowerCase().includes(query)
    );
  }, [query, sales]);

  const filteredPurchases = useMemo(() => {
    if (!query) return purchases;
    return purchases.filter((p) =>
      `${p.name} ${p.setName} ${p.category}`.toLowerCase().includes(query)
    );
  }, [purchases, query]);

  const unifiedActivity = useMemo<UnifiedActivityRow[]>(() => {
    const purchaseItems: UnifiedActivityRow[] = filteredPurchases.map((p) => ({
      key: `purchase-${p.id}`,
      cardId: p.id,
      type: "purchase",
      cardName: p.name,
      setName: p.setName,
      detail: `${getCategoryLabel(p.category)} • ${CARD_STATUS_LABELS[p.status]}`,
      quantity: p.quantity,
      amountCents: p.costBasisCents * p.quantity,
      pnlCents: null,
      timestamp: p.createdAt,
    }));

    const saleItems: UnifiedActivityRow[] = filteredSales.map((s) => {
      const proceeds = s.salePriceCents * s.quantity;
      const feesAndShipping = (s.feesCents ?? 0) + (s.shippingCents ?? 0);
      const cost = s.costBasisCents * s.quantity;
      return {
        key: `sale-${s.id}`,
        cardId: s.cardId ?? null,
        type: "sale",
        cardName: s.cardName,
        setName: s.setName,
        detail: s.platform || "Direct Sale",
        quantity: s.quantity,
        amountCents: proceeds,
        pnlCents: proceeds - feesAndShipping - cost,
        timestamp: s.soldAt,
      };
    });

    return [...purchaseItems, ...saleItems].sort((a, b) => b.timestamp - a.timestamp);
  }, [filteredPurchases, filteredSales]);

  const activeTotalCount =
    tab === "sales"
      ? filteredSales.length
      : tab === "purchases"
        ? filteredPurchases.length
        : unifiedActivity.length;
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedSales = useMemo(() => {
    if (pageSize === 0) return filteredSales;
    const start = (safePage - 1) * pageSize;
    return filteredSales.slice(start, start + pageSize);
  }, [filteredSales, pageSize, safePage]);

  const pagedPurchases = useMemo(() => {
    if (pageSize === 0) return filteredPurchases;
    const start = (safePage - 1) * pageSize;
    return filteredPurchases.slice(start, start + pageSize);
  }, [filteredPurchases, pageSize, safePage]);

  const pagedActivity = useMemo(() => {
    if (pageSize === 0) return unifiedActivity;
    const start = (safePage - 1) * pageSize;
    return unifiedActivity.slice(start, start + pageSize);
  }, [unifiedActivity, pageSize, safePage]);

  const realizedPositive = salesSummary.realizedGainLossCents >= 0;

  return (
    <AppShell
      title="Transactions"
      subtitle="Track card purchases, sales, and realized profit & loss"
      needsSetup={false}
    >
      <section
        aria-label="Transaction summary"
        className="grid gap-4 @md/main:grid-cols-2 @4xl/main:grid-cols-4"
      >
        <Card className="py-5">
          <CardContent className="px-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Purchased ({totalPurchasedQty})
            </p>
            <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
              {formatCents(totalPurchasedCostCents)}
            </p>
          </CardContent>
        </Card>

        <Card className="py-5">
          <CardContent className="px-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Sales Proceeds ({salesSummary.totalQuantitySold} sold)
            </p>
            <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
              {formatCents(salesSummary.totalProceedsCents)}
            </p>
          </CardContent>
        </Card>

        <Card className="py-5">
          <CardContent className="px-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Sold Cost Basis
            </p>
            <p className="mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums text-foreground">
              {formatCents(salesSummary.totalCostBasisCents)}
            </p>
          </CardContent>
        </Card>

        <Card className="py-5">
          <CardContent className="px-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Realized Profit / Loss
            </p>
            <p
              className={`mt-2 text-[length:var(--text-kpi)] font-bold tabular-nums ${
                salesSummary.totalSalesCount === 0
                  ? "text-muted-foreground"
                  : realizedPositive
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {salesSummary.totalSalesCount > 0 && realizedPositive ? "+" : ""}
              {formatCents(salesSummary.realizedGainLossCents)}
            </p>
          </CardContent>
        </Card>
      </section>

      <Card className="overflow-hidden py-0 gap-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div
            role="tablist"
            aria-label="Transaction filter"
            className="inline-flex h-9 items-center rounded-lg border border-border bg-background p-0.5"
          >
            {(
              [
                { id: "all", label: `All Activity (${unifiedActivity.length})` },
                { id: "sales", label: `Sales (${filteredSales.length})` },
                { id: "purchases", label: `Purchases (${filteredPurchases.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setPage(1);
                }}
                className={`h-7 rounded-md px-3 text-xs font-medium transition-colors ${
                  tab === item.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute inset-y-0 start-2.5 my-auto h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search card, set, platform..."
              aria-label="Search transactions"
              className="ps-8 text-xs"
            />
          </div>
        </div>

        {tab === "sales" ? (
          <SalesLedgerPanel
            sales={pagedSales}
            summary={salesSummary}
            loading={loadingSales}
            onDeleteSale={(saleId) => void handleDeleteSale(saleId)}
          />
        ) : tab === "purchases" ? (
          pagedPurchases.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No purchased cards found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-3">Card</TableHead>
                    <TableHead className="px-3">Category</TableHead>
                    <TableHead className="px-3">Status</TableHead>
                    <TableHead className="px-3 text-end">Qty</TableHead>
                    <TableHead className="px-3 text-end">Cost Basis</TableHead>
                    <TableHead className="px-3 text-end">Date Added</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedPurchases.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="px-4">
                        <Link
                          href={`/collection?cardId=${encodeURIComponent(p.id)}`}
                          className="font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                        >
                          {p.name}
                        </Link>
                        {p.setName && <p className="text-xs text-muted-foreground">{p.setName}</p>}
                      </TableCell>
                      <TableCell className="px-4 text-muted-foreground">
                        {getCategoryLabel(p.category)}
                      </TableCell>
                      <TableCell className="px-4">
                        <Badge variant="outline" className="text-xs">
                          {CARD_STATUS_LABELS[p.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 text-end tabular-nums">{p.quantity}</TableCell>
                      <TableCell className="px-4 text-end font-medium tabular-nums">
                        {formatCents(p.costBasisCents * p.quantity)}
                      </TableCell>
                      <TableCell className="px-4 text-end text-xs text-muted-foreground">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        ) : pagedActivity.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No transactions recorded yet. Add cards or mark a card as Sold to track activity.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-3">Type</TableHead>
                  <TableHead className="px-3">Card</TableHead>
                  <TableHead className="hidden px-3 xl:table-cell">Details</TableHead>
                  <TableHead className="px-3 text-end">Qty</TableHead>
                  <TableHead className="px-3 text-end">Amount</TableHead>
                  <TableHead className="px-3 text-end">Realized P&amp;L</TableHead>
                  <TableHead className="px-3 text-end">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedActivity.map((item) => (
                  <TableRow key={item.key}>
                    <TableCell className="px-3">
                      {item.type === "sale" ? (
                        <Badge
                          variant="outline"
                          className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        >
                          <ArrowUpRight className="h-3 w-3" />
                          Sold
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        >
                          <ArrowDownLeft className="h-3 w-3" />
                          Purchased
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[200px] px-3">
                      {item.cardId ? (
                        <Link
                          href={`/collection?cardId=${encodeURIComponent(item.cardId)}`}
                          className="block truncate font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                        >
                          {item.cardName}
                        </Link>
                      ) : (
                        <p className="truncate font-medium text-foreground">{item.cardName}</p>
                      )}
                      {item.setName && (
                        <p className="truncate text-xs text-muted-foreground">{item.setName}</p>
                      )}
                    </TableCell>
                    <TableCell className="hidden px-3 text-xs text-muted-foreground xl:table-cell">
                      {item.detail}
                    </TableCell>
                    <TableCell className="px-3 text-end tabular-nums">{item.quantity}</TableCell>
                    <TableCell className="px-3 text-end font-medium tabular-nums">
                      {formatCents(item.amountCents)}
                    </TableCell>
                    <TableCell
                      className={`px-3 text-end font-semibold tabular-nums ${
                        item.pnlCents === null
                          ? "text-muted-foreground"
                          : item.pnlCents >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {item.pnlCents === null
                        ? "—"
                        : `${item.pnlCents >= 0 ? "+" : ""}${formatCents(item.pnlCents)}`}
                    </TableCell>
                    <TableCell className="px-4 text-end text-xs text-muted-foreground">
                      {new Date(item.timestamp).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <CollectionPaginationBar
          totalCount={activeTotalCount}
          pageSize={pageSize}
          safePage={safePage}
          totalPages={totalPages}
          itemLabel="transactions"
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          onPageChange={setPage}
        />
      </Card>
    </AppShell>
  );
}
