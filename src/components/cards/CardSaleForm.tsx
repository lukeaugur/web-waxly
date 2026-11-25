"use client";

interface CardSaleFormProps {
  maxQuantity: number;
  sellQty: string;
  sellPrice: string;
  sellFees: string;
  sellShipping: string;
  sellPlatform: string;
  sellNotes: string;
  selling: boolean;
  onQtyChange: (val: string) => void;
  onPriceChange: (val: string) => void;
  onFeesChange: (val: string) => void;
  onShippingChange: (val: string) => void;
  onPlatformChange: (val: string) => void;
  onNotesChange: (val: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Inline sale logging form inside CardDetailDrawer. */
export function CardSaleForm({
  maxQuantity,
  sellQty,
  sellPrice,
  sellFees,
  sellShipping,
  sellPlatform,
  sellNotes,
  selling,
  onQtyChange,
  onPriceChange,
  onFeesChange,
  onShippingChange,
  onPlatformChange,
  onNotesChange,
  onCancel,
  onSubmit,
}: CardSaleFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="mb-4 space-y-3 rounded-2xl border border-emerald-500/30 bg-zinc-900/70 p-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Log Card Sale</h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-zinc-400 hover:text-white"
        >
          Cancel
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="mb-1 block text-[11px] text-zinc-400">
            Qty (max {maxQuantity})
          </label>
          <input
            type="number"
            min={1}
            max={maxQuantity}
            value={sellQty}
            onChange={(e) => onQtyChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-zinc-400">Sale Price / Unit ($)</label>
          <input
            value={sellPrice}
            onChange={(e) => onPriceChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-zinc-400">Platform</label>
          <input
            value={sellPlatform}
            onChange={(e) => onPlatformChange(e.target.value)}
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
            onChange={(e) => onFeesChange(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] text-zinc-400">Shipping ($)</label>
          <input
            value={sellShipping}
            onChange={(e) => onShippingChange(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>
      </div>
      <input
        value={sellNotes}
        onChange={(e) => onNotesChange(e.target.value)}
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
  );
}
