"use client";

import { useState } from "react";
import type { CardRow } from "@/db/schema";
import { tryParseDollarsToCents } from "@/lib/portfolio";
import type { z } from "zod";
import type { sellCardSchema } from "@/lib/validation";
import { CardSaleForm } from "./CardSaleForm";

interface CardSalesSectionProps {
  card: CardRow;
  onCancel: () => void;
  onSaleLogged: (result: {
    remainingQuantity: number;
    archivedOrDeleted: boolean;
    message?: string;
  }) => void;
  onError: (message: string) => void;
}

export function CardSalesSection({
  card,
  onCancel,
  onSaleLogged,
  onError,
}: CardSalesSectionProps) {
  const [sellQty, setSellQty] = useState("1");
  const [sellPrice, setSellPrice] = useState((card.marketValueCents / 100).toFixed(2));
  const [sellFees, setSellFees] = useState("0.00");
  const [sellShipping, setSellShipping] = useState("0.00");
  const [sellPlatform, setSellPlatform] = useState("eBay");
  const [sellNotes, setSellNotes] = useState("");
  const [selling, setSelling] = useState(false);

  async function handleLogSale(e: React.FormEvent) {
    e.preventDefault();
    setSelling(true);
    try {
      const qty = Number(sellQty);
      if (!Number.isInteger(qty) || qty < 1 || qty > card.quantity) {
        throw new Error(`Enter a whole quantity between 1 and ${card.quantity}.`);
      }
      const salePriceCents = tryParseDollarsToCents(sellPrice);
      const feesCents = tryParseDollarsToCents(sellFees);
      const shippingCents = tryParseDollarsToCents(sellShipping);
      if (salePriceCents === null || feesCents === null || shippingCents === null) {
        throw new Error("Enter valid dollar amounts (e.g. 25.00).");
      }
      const sellBody: z.input<typeof sellCardSchema> = {
        quantity: qty,
        salePriceCents,
        feesCents,
        shippingCents,
        platform: sellPlatform.trim(),
        notes: sellNotes.trim(),
      };
      const res = await fetch(`/api/cards/${encodeURIComponent(card.id)}/sell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sellBody),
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
      onSaleLogged({
        remainingQuantity: data.remainingQuantity ?? card.quantity - qty,
        archivedOrDeleted: Boolean(data.deleted || data.archived),
        message: `Logged sale of ${qty}.`,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to log sale");
    } finally {
      setSelling(false);
    }
  }

  return (
    <CardSaleForm
      maxQuantity={card.quantity}
      sellQty={sellQty}
      sellPrice={sellPrice}
      sellFees={sellFees}
      sellShipping={sellShipping}
      sellPlatform={sellPlatform}
      sellNotes={sellNotes}
      selling={selling}
      onQtyChange={setSellQty}
      onPriceChange={setSellPrice}
      onFeesChange={setSellFees}
      onShippingChange={setSellShipping}
      onPlatformChange={setSellPlatform}
      onNotesChange={setSellNotes}
      onCancel={onCancel}
      onSubmit={handleLogSale}
    />
  );
}
