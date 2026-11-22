"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Camera,
  DollarSign,
  ExternalLink,
  ImageOff,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type { CardRow, PriceSnapshotRow } from "@/db/schema";
import { buildCertVerifyUrl } from "@/lib/certLookup";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import { calculateCardMomentum } from "@/lib/hygiene";
import { calculateNetProceedsCents, evaluateCardRisk } from "@/lib/intelligence";
import { formatCents, parseDollarsToCents } from "@/lib/portfolio";
import { getPriceSyncDisplay } from "@/lib/syncStatus";
import { calculateCardAth } from "@/lib/tickerAndAth";
import {
  BUY_THESIS_LABELS,
  CARD_STATUS_LABELS,
  parseCardAttributes,
  type BuyThesis,
} from "@/lib/validation";

interface CardDetailDrawerProps {
  card: CardRow;
  collectionName?: string | null;
  onClose: () => void;
  onEdit: (card: CardRow) => void;
  onCardUpdated: (card: CardRow) => void;
  onCardSold?: () => void;
}

const SPARK_W = 360;
const SPARK_H = 88;
const SPARK_PAD = 8;

function formatSnapshotDate(ms: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date(ms));
}

export function CardDetailDrawer({
  card,
  collectionName,
  onClose,
  onEdit,
  onCardUpdated,
  onCardSold,
}: CardDetailDrawerProps) {
  const gradId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fetchedCard, setFetchedCard] = useState<CardRow | null>(null);
  const currentCard = fetchedCard && fetchedCard.id === card.id ? fetchedCard : card;
  const [snapshots, setSnapshots] = useState<PriceSnapshotRow[]>([]);
  const [loadedCardId, setLoadedCardId] = useState<string | null>(null);
  const loadingSnapshots = loadedCardId !== card.id;
  const [syncing, setSyncing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showSellForm, setShowSellForm] = useState(false);
  const [sellQty, setSellQty] = useState("1");
  const [sellPrice, setSellPrice] = useState((card.marketValueCents / 100).toFixed(2));
  const [sellFees, setSellFees] = useState("0.00");
  const [sellShipping, setSellShipping] = useState("0.00");
  const [sellPlatform, setSellPlatform] = useState("eBay");
  const [sellNotes, setSellNotes] = useState("");
  const [selling, setSelling] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/cards/${encodeURIComponent(card.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { card?: CardRow; snapshots?: PriceSnapshotRow[] } | null) => {
        if (!active || !data) return;
        if (data.card) setFetchedCard(data.card);
        if (Array.isArray(data.snapshots)) setSnapshots(data.snapshots);
      })
      .catch(() => {
        // Ignore transient fetch errors in drawer
      })
      .finally(() => {
        if (active) setLoadedCardId(card.id);
      });

    return () => {
      active = false;
    };
  }, [card.id]);

  const attrs = useMemo(
    () => parseCardAttributes(currentCard.attributes),
    [currentCard.attributes]
  );

  const imageUrl = typeof attrs.imageUrl === "string" ? attrs.imageUrl : null;
  const isLocalPhoto = Boolean(imageUrl && imageUrl.includes("/photo"));
  const certNumber = typeof attrs.certNumber === "string" ? attrs.certNumber : null;
  const gradeCompany = typeof attrs.gradeCompany === "string" ? attrs.gradeCompany : null;
  const gradeValue = typeof attrs.gradeValue === "string" ? attrs.gradeValue : null;

  const totalMarket = currentCard.marketValueCents * Math.max(0, currentCard.quantity);
  const totalNet = calculateNetProceedsCents(
    currentCard.marketValueCents,
    currentCard.quantity
  );
  const totalCost = currentCard.costBasisCents * Math.max(0, currentCard.quantity);
  const gainLoss = totalMarket - totalCost;
  const gainPositive = gainLoss >= 0;

  const riskAlert = evaluateCardRisk({
    category: currentCard.category,
    year: currentCard.year,
    condition: currentCard.condition,
    marketValueCents: currentCard.marketValueCents,
  });
  const liquidityTier =
    typeof attrs.liquidityTier === "string" ? attrs.liquidityTier : null;
  const buyThesis =
    typeof attrs.buyThesis === "string" ? (attrs.buyThesis as BuyThesis) : null;

  const syncDisplay = getPriceSyncDisplay(
    currentCard.lastPriceSyncAt,
    currentCard.lastPriceSyncStatus
  );

  const compsUrl = getEbaySoldUrl(
    buildCardCompQuery({
      category: currentCard.category,
      name: currentCard.name,
      setName: currentCard.setName,
      cardNumber: currentCard.cardNumber,
      year: currentCard.year,
      attributes: attrs,
    })
  );

  const momentum = useMemo(() => calculateCardMomentum(snapshots), [snapshots]);
  const ath = useMemo(
    () => calculateCardAth(currentCard.marketValueCents, snapshots),
    [currentCard.marketValueCents, snapshots]
  );

  const sparkline = useMemo(() => {
    if (snapshots.length < 2) return null;
    const values = snapshots.map((s) => s.marketValueCents);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    const pad = span > 0 ? span * 0.15 : Math.max(100, max * 0.1);
    const yMin = Math.max(0, min - pad);
    const yMax = max + pad;
    const effSpan = Math.max(1, yMax - yMin);

    const coords = snapshots.map((s, idx) => {
      const x =
        SPARK_PAD + (idx / (snapshots.length - 1)) * (SPARK_W - SPARK_PAD * 2);
      const y =
        SPARK_PAD + (1 - (s.marketValueCents - yMin) / effSpan) * (SPARK_H - SPARK_PAD * 2);
      return { x, y, snap: s };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
      SPARK_H - SPARK_PAD
    ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(SPARK_H - SPARK_PAD).toFixed(1)} Z`;

    return { coords, linePath, areaPath, min, max };
  }, [snapshots]);

  async function handleResync() {
    setSyncing(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/sync`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Price sync failed");
      const data = (await res.json()) as {
        status: "updated" | "no_data" | "error";
        card?: CardRow;
        snapshots?: PriceSnapshotRow[];
      };
      if (data.card) {
        setFetchedCard(data.card);
        onCardUpdated(data.card);
      }
      if (Array.isArray(data.snapshots)) {
        setSnapshots(data.snapshots);
      }
      setActionMessage(
        data.status === "updated"
          ? "Market value synced and snapshot recorded."
          : data.status === "no_data"
            ? "No pricing data found for this card."
            : "Price sync encountered an error."
      );
    } catch {
      setActionMessage("Failed to sync card price.");
    } finally {
      setSyncing(false);
    }
  }

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setActionMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/photo`, {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { card?: CardRow; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Photo upload failed");
      }
      if (data.card) {
        setFetchedCard(data.card);
        onCardUpdated(data.card);
      }
      setActionMessage("Card photo saved.");
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemovePhoto() {
    setUploadingPhoto(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/photo`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { card?: CardRow };
      if (res.ok && data.card) {
        setFetchedCard(data.card);
        onCardUpdated(data.card);
        setActionMessage("Local photo removed.");
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleLogSale(e: React.FormEvent) {
    e.preventDefault();
    setSelling(true);
    setActionMessage(null);
    try {
      const qty = Math.max(1, Number(sellQty) || 1);
      const salePriceCents = parseDollarsToCents(sellPrice);
      const feesCents = parseDollarsToCents(sellFees);
      const shippingCents = parseDollarsToCents(sellShipping);
      const res = await fetch(`/api/cards/${encodeURIComponent(currentCard.id)}/sell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: qty,
          salePriceCents,
          feesCents,
          shippingCents,
          platform: sellPlatform.trim(),
          notes: sellNotes.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        remainingQuantity?: number;
        archived?: boolean;
        deleted?: boolean;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to log sale");
      }
      setShowSellForm(false);
      if (data.deleted || data.archived) {
        onCardSold?.();
        onClose();
      } else {
        const updated = {
          ...currentCard,
          quantity: data.remainingQuantity ?? currentCard.quantity - qty,
        };
        setFetchedCard(updated);
        onCardUpdated(updated);
        onCardSold?.();
        setActionMessage(`Logged sale of ${qty}.`);
      }
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Failed to log sale");
    } finally {
      setSelling(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Card details for ${currentCard.name}`}
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs font-medium uppercase text-amber-300">
                {currentCard.category}
              </span>
              <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-300">
                {currentCard.condition}
                {gradeCompany && gradeValue ? ` · ${gradeCompany} ${gradeValue}` : ""}
              </span>
              <span className="rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-xs font-medium text-amber-300">
                {CARD_STATUS_LABELS[currentCard.status] ?? "Vaulted"}
              </span>
              {riskAlert && (
                <span
                  title={riskAlert.detail}
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                    riskAlert.level === "amber"
                      ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                      : riskAlert.level === "emerald"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-zinc-700 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  {riskAlert.label}
                </span>
              )}
              {liquidityTier && (
                <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-xs capitalize text-zinc-300">
                  {liquidityTier}
                </span>
              )}
              {buyThesis && (
                <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-xs text-amber-200">
                  {BUY_THESIS_LABELS[buyThesis] ?? buyThesis}
                </span>
              )}
              {collectionName && (
                <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-400">
                  {collectionName}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-white">{currentCard.name}</h2>
            <p className="text-sm text-zinc-400">
              {currentCard.setName || "Unlisted set"}
              {currentCard.cardNumber ? ` #${currentCard.cardNumber}` : ""}
              {currentCard.year ? ` (${currentCard.year})` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card details"
            className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Artwork & Local Photo */}
        <div className="mb-5 flex items-center gap-4 rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <div className="flex h-36 w-26 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt={currentCard.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-zinc-600">
                <ImageOff className="h-6 w-6" />
                <span className="text-[10px]">No Artwork</span>
              </div>
            )}
          </div>

          <div className="flex flex-1 flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Card Visual
            </p>
            <p className="text-xs text-zinc-500">
              Upload a local photo (`data/uploads/`) or auto-fill MTG art via Scryfall.
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoSelected}
                className="hidden"
                aria-label="Upload card photo"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
                {uploadingPhoto ? "Uploading..." : imageUrl ? "Replace Photo" : "Upload Photo"}
              </button>
              {isLocalPhoto && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-rose-400 transition hover:border-rose-500/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Valuation & Sync Status */}
        <div className="mb-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
            <p className="text-xs text-zinc-400">Market Value (Qty {currentCard.quantity})</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-white">
              {formatCents(totalMarket)}
            </p>
            <p className="text-xs tabular-nums text-zinc-500">
              {formatCents(currentCard.marketValueCents)} ea · Net:{" "}
              <span className="text-amber-300">{formatCents(totalNet)}</span>
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
            <p className="flex items-center gap-1 text-xs text-zinc-400">
              Unrealized P&amp;L
              {gainPositive ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
              )}
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                gainPositive ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {gainPositive ? "+" : ""}
              {formatCents(gainLoss)}
            </p>
            <p className="text-xs tabular-nums text-zinc-500">
              Cost: {formatCents(totalCost)}
            </p>
          </div>
        </div>

        {/* Sync Status & Slab Cert */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                syncDisplay.tone === "emerald"
                  ? "bg-emerald-400"
                  : syncDisplay.tone === "amber"
                    ? "bg-amber-400"
                    : syncDisplay.tone === "rose"
                      ? "bg-rose-400"
                      : "bg-zinc-600"
              }`}
            />
            <span className="text-zinc-300" title={syncDisplay.detailText}>
              {syncDisplay.shortLabel}
            </span>
          </div>
          {certNumber && (
            <a
              href={buildCertVerifyUrl(certNumber, gradeCompany ?? undefined)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-amber-300 hover:text-amber-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Verify Cert #{certNumber}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {/* Per-Card Price History Sparkline */}
        <div className="mb-5 rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">Price History</h3>
              {momentum && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums ${
                    momentum.direction === "rising"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : momentum.direction === "cooling"
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {momentum.direction === "rising"
                    ? `↗ ${momentum.label} (+${momentum.deltaPercent}%)`
                    : momentum.direction === "cooling"
                      ? `↘ ${momentum.label} (${momentum.deltaPercent}%)`
                      : `→ ${momentum.label}`}
                </span>
              )}
            </div>
            <span className="text-xs text-zinc-500">{snapshots.length} snapshots</span>
          </div>

          {loadingSnapshots ? (
            <p className="py-6 text-center text-xs text-zinc-500">Loading snapshots...</p>
          ) : snapshots.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              No snapshots recorded yet.
            </p>
          ) : snapshots.length === 1 || !sparkline ? (
            <p className="py-4 text-center text-xs text-zinc-400 tabular-nums">
              1 snapshot on {formatSnapshotDate(snapshots[0].recordedAt)}:{" "}
              <span className="font-semibold text-amber-300">
                {formatCents(snapshots[0].marketValueCents)}
              </span>{" "}
              ({snapshots[0].source})
            </p>
          ) : (
            <>
              <svg
                viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
                className="h-22 w-full overflow-visible"
                role="img"
                aria-label="Per-card price history sparkline"
              >
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={sparkline.areaPath} fill={`url(#${gradId})`} />
                <path
                  d={sparkline.linePath}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {sparkline.coords.map((c) => (
                  <circle
                    key={c.snap.id}
                    cx={c.x}
                    cy={c.y}
                    r="2.5"
                    fill="#fbbf24"
                    stroke="#09090b"
                    strokeWidth="1"
                  />
                ))}
              </svg>
              <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                <span>Low: {formatCents(sparkline.min)}</span>
                {ath && (
                  <span className={ath.atAth ? "font-semibold text-emerald-400" : "text-zinc-400"}>
                    {ath.atAth
                      ? "At All-Time High!"
                      : `ATH: ${formatCents(ath.athCents)} (${ath.offPeakPercent}%)`}
                  </span>
                )}
                <span>High: {formatCents(sparkline.max)}</span>
              </div>
              <ul className="mt-3 max-h-28 divide-y divide-zinc-800/60 overflow-y-auto text-xs">
                {[...snapshots]
                  .reverse()
                  .slice(0, 5)
                  .map((s) => (
                    <li key={s.id} className="flex items-center justify-between py-1.5">
                      <span className="text-zinc-400">
                        {formatSnapshotDate(s.recordedAt)} ·{" "}
                        <span className="uppercase text-zinc-500">{s.source}</span>
                      </span>
                      <span className="font-medium tabular-nums text-zinc-200">
                        {formatCents(s.marketValueCents)}
                      </span>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </div>

        {currentCard.notes && (
          <div className="mb-5 rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-3.5">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Notes</p>
            <p className="mt-1 text-sm text-zinc-300">{currentCard.notes}</p>
          </div>
        )}

        {actionMessage && (
          <p className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            {actionMessage}
          </p>
        )}

        {showSellForm && (
          <form
            onSubmit={handleLogSale}
            className="mb-4 space-y-3 rounded-2xl border border-emerald-500/30 bg-zinc-900/70 p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Log Card Sale</h3>
              <button
                type="button"
                onClick={() => setShowSellForm(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Qty (max {currentCard.quantity})</label>
                <input
                  type="number"
                  min={1}
                  max={currentCard.quantity}
                  value={sellQty}
                  onChange={(e) => setSellQty(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Sale Price / Unit ($)</label>
                <input
                  value={sellPrice}
                  onChange={(e) => setSellPrice(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Platform</label>
                <input
                  value={sellPlatform}
                  onChange={(e) => setSellPlatform(e.target.value)}
                  placeholder="eBay, Local..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Fees ($)</label>
                <input
                  value={sellFees}
                  onChange={(e) => setSellFees(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Shipping ($)</label>
                <input
                  value={sellShipping}
                  onChange={(e) => setSellShipping(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
            <input
              value={sellNotes}
              onChange={(e) => setSellNotes(e.target.value)}
              placeholder="Optional sale notes..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
            />
            <button
              type="submit"
              disabled={selling}
              className="w-full rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {selling ? "Recording Sale..." : "Confirm Sale & Update Inventory"}
            </button>
          </form>
        )}

        {/* Quick Actions */}
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-4">
          <a
            href={compsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300"
          >
            eBay Comps
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            disabled={syncing}
            onClick={handleResync}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-zinc-900 px-3 py-2 text-xs font-medium text-amber-300 transition hover:border-amber-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Re-Sync Price"}
          </button>
          <button
            type="button"
            onClick={() => setShowSellForm((prev) => !prev)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-zinc-900 px-3 py-2 text-xs font-medium text-emerald-300 transition hover:border-emerald-400"
          >
            <DollarSign className="h-3.5 w-3.5" />
            Log Sale
          </button>
          <button
            type="button"
            onClick={() => onEdit(currentCard)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Card
          </button>
        </div>
      </aside>
    </div>
  );
}
