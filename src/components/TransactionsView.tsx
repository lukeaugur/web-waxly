"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
  CARD_STATUS_LABELS,
  getCategoryLabel,
} from "@/lib/cardConstants";
import { formatCents, type SalesSummary } from "@/lib/portfolio";
import type {
  PurchaseRecord,
  TransactionTab,
  UnifiedActivityRow,
} from "@/lib/transactionsQuery";
import { AppShell } from "./AppShell";
import { CollectionPaginationBar } from "./CollectionPaginationBar";
import { SalesLedgerPanel } from "./SalesLedgerPanel";
import { SoldCardDetailDrawer } from "./SoldCardDetailDrawer";

export type { PurchaseRecord };

interface TransactionsCounts {
  all: number;
  sales: number;
  purchases: number;
}

interface TransactionsViewProps {
  initialSales: SaleRow[];
  initialSalesSummary: SalesSummary;
  purchases: PurchaseRecord[];
  totalPurchasedCostCents: number;
  totalPurchasedQty: number;
  initialActivity?: UnifiedActivityRow[];
  initialCounts?: TransactionsCounts;
}

export function TransactionsView({
  initialSales,
  initialSalesSummary,
  purchases: initialPurchases,
  totalPurchasedCostCents: initialPurchasedCostCents,
  totalPurchasedQty: initialPurchasedQty,
  initialActivity = [],
  initialCounts,
}: TransactionsViewProps) {
  const serverPaginated = initialCounts !== undefined;
  const [sales, setSales] = useState<SaleRow[]>(initialSales);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>(initialPurchases);
  const [serverActivity, setServerActivity] = useState<UnifiedActivityRow[]>(initialActivity);
  const [serverCounts, setServerCounts] = useState<TransactionsCounts>(
    initialCounts ?? {
      all: initialPurchases.length + initialSales.length,
      sales: initialSales.length,
      purchases: initialPurchases.length,
    }
  );
  const [salesSummary, setSalesSummary] = useState<SalesSummary>(initialSalesSummary);
  const [totalPurchasedCostCents, setTotalPurchasedCostCents] = useState(initialPurchasedCostCents);
  const [totalPurchasedQty, setTotalPurchasedQty] = useState(initialPurchasedQty);
  const [loadingSales, setLoadingSales] = useState(false);
  const [tab, setTab] = useState<TransactionTab>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedSale, setSelectedSale] = useState<SaleRow | null>(null);

  const buildQueryUrl = useCallback(
    (includeSummary = false) => {
      const params = new URLSearchParams();
      params.set("tab", tab);
      if (search.trim()) params.set("q", search.trim());
      const lim = pageSize > 0 ? pageSize : 250;
      const off = (Math.max(1, page) - 1) * lim;
      params.set("limit", String(lim));
      params.set("offset", String(off));
      if (includeSummary) params.set("includeSummary", "1");
      return `/api/transactions?${params.toString()}`;
    },
    [tab, search, pageSize, page]
  );

  const lastFetchedUrlRef = useRef<string | null>(null);
  const prevSearchRef = useRef<string>(search);

  useEffect(() => {
    if (!serverPaginated) return;
    const nextUrl = buildQueryUrl();
    if (lastFetchedUrlRef.current === null) {
      lastFetchedUrlRef.current = nextUrl;
      return;
    }
    if (nextUrl === lastFetchedUrlRef.current) return;

    const searchChanged = prevSearchRef.current !== search;
    prevSearchRef.current = search;
    const delayMs = searchChanged ? 150 : 0;

    let ignore = false;
    const controller = new AbortController();
    const runFetch = async () => {
      setLoadingSales(true);
      try {
        const res = await fetch(nextUrl, { signal: controller.signal });
        if (!res.ok || ignore) return;
        const data = (await res.json()) as {
          sales: SaleRow[];
          purchases: PurchaseRecord[];
          activity: UnifiedActivityRow[];
          counts: TransactionsCounts;
        };
        if (ignore) return;
        lastFetchedUrlRef.current = nextUrl;
        setSales(data.sales);
        setPurchases(data.purchases);
        setServerActivity(data.activity);
        setServerCounts(data.counts);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (!ignore) setLoadingSales(false);
      }
    };

    const timer = delayMs > 0 ? setTimeout(runFetch, delayMs) : null;
    if (delayMs === 0) {
      void runFetch();
    }
    return () => {
      ignore = true;
      if (timer) clearTimeout(timer);
      controller.abort();
    };
  }, [serverPaginated, buildQueryUrl, search]);

  async function refreshSales() {
    setLoadingSales(true);
    try {
      if (serverPaginated) {
        const res = await fetch(buildQueryUrl(true));
        if (res.ok) {
          const data = (await res.json()) as {
            sales: SaleRow[];
            purchases: PurchaseRecord[];
            activity: UnifiedActivityRow[];
            counts: TransactionsCounts;
            salesSummary?: SalesSummary;
            totalPurchasedCostCents?: number;
            totalPurchasedQty?: number;
          };
          setSales(data.sales);
          setPurchases(data.purchases);
          setServerActivity(data.activity);
          setServerCounts(data.counts);
          if (data.salesSummary) setSalesSummary(data.salesSummary);
          if (typeof data.totalPurchasedCostCents === "number") {
            setTotalPurchasedCostCents(data.totalPurchasedCostCents);
          }
          if (typeof data.totalPurchasedQty === "number") {
            setTotalPurchasedQty(data.totalPurchasedQty);
          }
        }
      } else {
        const res = await fetch("/api/sales");
        if (res.ok) {
          const data = (await res.json()) as { sales: SaleRow[]; summary: SalesSummary };
          setSales(data.sales);
          setSalesSummary(data.summary);
        }
      }
    } finally {
      setLoadingSales(false);
    }
  }

  async function handleDeleteSale(saleId: string) {
    const res = await fetch(`/api/sales/${saleId}`, { method: "DELETE" });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error || "Failed to undo sale");
    }
    setSelectedSale((prev) => (prev?.id === saleId ? null : prev));
    await refreshSales();
  }

  async function handleOpenSaleFromActivity(activityKey: string) {
    const saleId = activityKey.startsWith("sale-") ? activityKey.slice(5) : activityKey;
    const localSale = sales.find((s) => s.id === saleId);
    if (localSale) {
      setSelectedSale(localSale);
      return;
    }
    try {
      const res = await fetch(`/api/sales/${encodeURIComponent(saleId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { sale?: SaleRow };
      if (data.sale) {
        setSelectedSale(data.sale);
      }
    } catch {
      // Ignore transient fetch errors
    }
  }

  const query = search.trim().toLowerCase();

  const filteredSales = useMemo(() => {
    if (serverPaginated) return sales;
    if (!query) return sales;
    return sales.filter((s) =>
      `${s.cardName} ${s.setName} ${s.platform}`.toLowerCase().includes(query)
    );
  }, [query, sales, serverPaginated]);

  const filteredPurchases = useMemo(() => {
    if (serverPaginated) return purchases;
    if (!query) return purchases;
    return purchases.filter((p) =>
      `${p.name} ${p.setName} ${p.category}`.toLowerCase().includes(query)
    );
  }, [purchases, query, serverPaginated]);

  const unifiedActivity = useMemo<UnifiedActivityRow[]>(() => {
    if (serverPaginated) return serverActivity;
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
  }, [filteredPurchases, filteredSales, serverActivity, serverPaginated]);

  const counts = serverPaginated
    ? serverCounts
    : {
        all: unifiedActivity.length,
        sales: filteredSales.length,
        purchases: filteredPurchases.length,
      };

  const activeTotalCount =
    tab === "sales" ? counts.sales : tab === "purchases" ? counts.purchases : counts.all;
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedSales = useMemo(() => {
    if (serverPaginated) return sales;
    if (pageSize === 0) return filteredSales;
    const start = (safePage - 1) * pageSize;
    return filteredSales.slice(start, start + pageSize);
  }, [filteredSales, pageSize, safePage, sales, serverPaginated]);

  const pagedPurchases = useMemo(() => {
    if (serverPaginated) return purchases;
    if (pageSize === 0) return filteredPurchases;
    const start = (safePage - 1) * pageSize;
    return filteredPurchases.slice(start, start + pageSize);
  }, [filteredPurchases, pageSize, safePage, purchases, serverPaginated]);

  const pagedActivity = useMemo(() => {
    if (serverPaginated) return serverActivity;
    if (pageSize === 0) return unifiedActivity;
    const start = (safePage - 1) * pageSize;
    return unifiedActivity.slice(start, start + pageSize);
  }, [unifiedActivity, pageSize, safePage, serverActivity, serverPaginated]);

  const realizedPositive = salesSummary.realizedGainLossCents >= 0;

  return (
    <AppShell
      title="Transactions"
      subtitle="Track card purchases, sales, and realized profit & loss"
      needsSetup={false}
    >
      <section
        aria-label="Transaction summary"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <Card className="py-3">
          <CardContent className="px-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Total Purchased ({totalPurchasedQty.toLocaleString()})
            </p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {formatCents(totalPurchasedCostCents)}
            </p>
          </CardContent>
        </Card>

        <Card className="py-3">
          <CardContent className="px-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Sales Proceeds ({salesSummary.totalQuantitySold.toLocaleString()} sold)
            </p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {formatCents(salesSummary.totalProceedsCents)}
            </p>
          </CardContent>
        </Card>

        <Card className="py-3">
          <CardContent className="px-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Sold Cost Basis
            </p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {formatCents(salesSummary.totalCostBasisCents)}
            </p>
          </CardContent>
        </Card>

        <Card className="py-3">
          <CardContent className="px-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Realized Profit / Loss
            </p>
            <p
              className={`mt-0.5 text-lg font-bold tabular-nums ${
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
            {salesSummary.totalFeesCents + salesSummary.totalShippingCents > 0 && (
              <p className="text-[11px] tabular-nums text-muted-foreground">
                Incl. -{formatCents(salesSummary.totalFeesCents + salesSummary.totalShippingCents)} fees/ship
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="overflow-hidden gap-0 py-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-3">
          <div
            role="tablist"
            aria-label="Transaction filter"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: "all", label: `All Activity (${counts.all.toLocaleString()})` },
                { id: "sales", label: `Sales (${counts.sales.toLocaleString()})` },
                { id: "purchases", label: `Purchases (${counts.purchases.toLocaleString()})` },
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
                className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                  tab === item.id
                    ? "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 hover:bg-amber-500/20 dark:text-amber-300"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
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
              className="h-8 ps-8 text-xs"
            />
          </div>
        </div>

        {tab === "sales" ? (
          <SalesLedgerPanel
            sales={pagedSales}
            summary={salesSummary}
            loading={loadingSales}
            hideSummary
            onSelectSale={setSelectedSale}
            onDeleteSale={(saleId) => {
              void handleDeleteSale(saleId).catch(() => {
                // Error already handled via UI or non-blocking fallback
              });
            }}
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
                  <TableRow className="text-xs uppercase tracking-wider text-muted-foreground">
                    <TableHead className="px-4 py-2">Card</TableHead>
                    <TableHead className="px-3 py-2">Category</TableHead>
                    <TableHead className="px-3 py-2">Status</TableHead>
                    <TableHead className="px-3 py-2 text-end">Qty</TableHead>
                    <TableHead className="px-3 py-2 text-end">Cost Basis</TableHead>
                    <TableHead className="px-4 py-2 text-end">Date Added</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedPurchases.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="px-4 py-2.5">
                        <Link
                          href={`/collection?cardId=${encodeURIComponent(p.id)}`}
                          className="font-medium text-foreground hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                        >
                          {p.name}
                        </Link>
                        {p.setName && (
                          <p className="text-xs leading-tight text-muted-foreground">{p.setName}</p>
                        )}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-xs text-muted-foreground">
                        {getCategoryLabel(p.category)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge variant="outline" className="text-xs">
                          {CARD_STATUS_LABELS[p.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-end tabular-nums">{p.quantity}</TableCell>
                      <TableCell className="px-3 py-2.5 text-end font-medium tabular-nums">
                        <div>{formatCents(p.costBasisCents * p.quantity)}</div>
                        {p.quantity > 1 && (
                          <div className="text-[11px] font-normal text-muted-foreground">
                            {formatCents(p.costBasisCents)} ea
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-2.5 text-end text-xs text-muted-foreground" suppressHydrationWarning>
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
                <TableRow className="text-xs uppercase tracking-wider text-muted-foreground">
                  <TableHead className="px-4 py-2">Type</TableHead>
                  <TableHead className="px-3 py-2">Card</TableHead>
                  <TableHead className="hidden px-3 py-2 xl:table-cell">Details</TableHead>
                  <TableHead className="px-3 py-2 text-end">Qty</TableHead>
                  <TableHead className="px-3 py-2 text-end">Amount</TableHead>
                  <TableHead className="px-3 py-2 text-end">Realized P&amp;L</TableHead>
                  <TableHead className="px-4 py-2 text-end">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedActivity.map((item) => (
                  <TableRow key={item.key}>
                    <TableCell className="px-4 py-2.5">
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
                    <TableCell className="max-w-[220px] px-3 py-2.5">
                      {item.type === "sale" ? (
                        <button
                          type="button"
                          onClick={() => void handleOpenSaleFromActivity(item.key)}
                          className="block max-w-full truncate text-start font-medium text-foreground transition-colors hover:text-amber-600 hover:underline dark:hover:text-amber-300"
                        >
                          {item.cardName}
                        </button>
                      ) : item.cardId ? (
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
                        <p className="truncate text-xs leading-tight text-muted-foreground">
                          {item.setName}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden px-3 py-2.5 text-xs text-muted-foreground xl:table-cell">
                      {item.detail}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-end tabular-nums">
                      {item.quantity}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-end font-medium tabular-nums">
                      <div>{formatCents(item.amountCents)}</div>
                      {item.quantity > 1 && (
                        <div className="text-[11px] font-normal text-muted-foreground">
                          {formatCents(Math.round(item.amountCents / item.quantity))} ea
                        </div>
                      )}
                    </TableCell>
                    <TableCell
                      className={`px-3 py-2.5 text-end font-semibold tabular-nums ${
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
                    <TableCell className="px-4 py-2.5 text-end text-xs text-muted-foreground" suppressHydrationWarning>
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

      {selectedSale && (
        <SoldCardDetailDrawer
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
          onUndoSale={handleDeleteSale}
        />
      )}
    </AppShell>
  );
}
