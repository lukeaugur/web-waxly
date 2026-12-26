"use client";

import { useMemo, useState } from "react";
import { Award, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildCardCompQuery, getEbaySoldUrl } from "@/lib/comps";
import {
  calculateGradingEv,
  estimateGradeValuesFromRaw,
  GRADING_FEE_PRESETS,
  suggestGemRateFromCard,
} from "@/lib/gradingEv";
import { formatCents, tryParseDollarsToCents } from "@/lib/portfolio";
import type { PreGradeHint } from "@/lib/scanner";

interface GradingEvCalculatorProps {
  cardId: string;
  cardName: string;
  setName: string;
  cardNumber: string;
  year: number | null;
  category: string;
  condition: string;
  rawMarketValueCents: number;
  attributes: Record<string, unknown>;
}

function centsToInput(cents: number): string {
  return (Math.max(0, cents) / 100).toFixed(2);
}

export function GradingEvCalculator({
  cardId,
  cardName,
  setName,
  cardNumber,
  year,
  category,
  condition,
  rawMarketValueCents,
  attributes,
}: GradingEvCalculatorProps) {
  const initialEstimates = useMemo(
    () => estimateGradeValuesFromRaw(rawMarketValueCents, category),
    [rawMarketValueCents, category]
  );

  const preGrade =
    attributes.preGrade && typeof attributes.preGrade === "object"
      ? (attributes.preGrade as PreGradeHint)
      : null;

  const [rawInput, setRawInput] = useState(() => centsToInput(rawMarketValueCents));
  const [psa9Input, setPsa9Input] = useState(() => centsToInput(initialEstimates.psa9ValueCents));
  const [psa10Input, setPsa10Input] = useState(() => centsToInput(initialEstimates.psa10ValueCents));
  const [feeInput, setFeeInput] = useState("25.00");
  const [shippingInput, setShippingInput] = useState("15.00");
  const [gemRate, setGemRate] = useState(() =>
    suggestGemRateFromCard({ condition, preGrade })
  );
  const [sellerFeePct, setSellerFeePct] = useState(0);

  const [fetchingComps, setFetchingComps] = useState(false);
  const [compNote, setCompNote] = useState<string>(
    "Using baseline multipliers — fetch live comps or enter sold prices."
  );

  const parsedInputs = useMemo(() => {
    const raw = tryParseDollarsToCents(rawInput);
    const psa9 = tryParseDollarsToCents(psa9Input);
    const psa10 = tryParseDollarsToCents(psa10Input);
    const fee = tryParseDollarsToCents(feeInput);
    const shipping = tryParseDollarsToCents(shippingInput);
    const hasInvalid =
      raw === null || psa9 === null || psa10 === null || fee === null || shipping === null;
    return {
      hasInvalid,
      raw: raw ?? 0,
      psa9: psa9 ?? 0,
      psa10: psa10 ?? 0,
      fee: fee ?? 0,
      shipping: shipping ?? 0,
    };
  }, [rawInput, psa9Input, psa10Input, feeInput, shippingInput]);

  const ev = useMemo(
    () =>
      calculateGradingEv({
        rawValueCents: parsedInputs.raw,
        psa9ValueCents: parsedInputs.psa9,
        psa10ValueCents: parsedInputs.psa10,
        gradingFeeCents: parsedInputs.fee,
        shippingInsuranceCents: parsedInputs.shipping,
        gemRatePercent: gemRate,
        sellingFeePercent: sellerFeePct,
      }),
    [parsedInputs, gemRate, sellerFeePct]
  );

  const psa9Url = useMemo(
    () =>
      getEbaySoldUrl(
        buildCardCompQuery({
          category,
          name: cardName,
          setName,
          cardNumber,
          year,
          attributes: { ...attributes, gradeCompany: "PSA", gradeValue: "9" },
        })
      ),
    [category, cardName, setName, cardNumber, year, attributes]
  );

  const psa10Url = useMemo(
    () =>
      getEbaySoldUrl(
        buildCardCompQuery({
          category,
          name: cardName,
          setName,
          cardNumber,
          year,
          attributes: { ...attributes, gradeCompany: "PSA", gradeValue: "10" },
        })
      ),
    [category, cardName, setName, cardNumber, year, attributes]
  );

  async function handleFetchComps() {
    setFetchingComps(true);
    try {
      const res = await fetch(`/api/cards/${cardId}/grading-ev`);
      if (!res.ok) throw new Error("Failed to fetch graded comps");
      const data = (await res.json()) as {
        psa9Cents: number;
        psa9Estimated: boolean;
        psa9Source: string | null;
        psa10Cents: number;
        psa10Estimated: boolean;
        psa10Source: string | null;
      };
      setPsa9Input(centsToInput(data.psa9Cents));
      setPsa10Input(centsToInput(data.psa10Cents));
      const sources = [
        !data.psa9Estimated && data.psa9Source ? `PSA 9: ${data.psa9Source}` : "PSA 9: est.",
        !data.psa10Estimated && data.psa10Source ? `PSA 10: ${data.psa10Source}` : "PSA 10: est.",
      ].join(" • ");
      setCompNote(sources);
    } catch {
      setCompNote(
        `Could not fetch live comps for "${buildCardCompQuery({ category, name: cardName, setName, cardNumber, year, attributes })}".`
      );
    } finally {
      setFetchingComps(false);
    }
  }

  const verdictStyles =
    ev.verdict === "grade"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : ev.verdict === "borderline"
        ? "border-amber-400/40 bg-amber-400/10 text-amber-800 dark:text-amber-200"
        : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300";

  const verdictLabel =
    ev.verdict === "grade"
      ? "Grade It"
      : ev.verdict === "borderline"
        ? "Borderline"
        : "Keep Raw";

  return (
    <div
      aria-label="Grading EV Calculator"
      className="mb-5 space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-amber-500" />
          <h3 className="text-sm font-semibold text-foreground">Should I Grade This?</h3>
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={fetchingComps}
          onClick={() => void handleFetchComps()}
        >
          {fetchingComps ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          Fetch PSA 9/10 Comps
        </Button>
      </div>

      {/* Verdict & Break-Even Summary */}
      <div className={`rounded-lg border px-3 py-2.5 text-xs ${verdictStyles}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">
            Verdict: {verdictLabel} ({ev.expectedGainCents >= 0 ? "+" : ""}
            {formatCents(ev.expectedGainCents)} EV)
          </span>
          <span className="font-medium tabular-nums">
            {ev.breakEvenGemRatePercent === null
              ? "Break-even: Never profitable at PSA 10"
              : `Break-even PSA 10 rate: ${ev.breakEvenGemRatePercent}%`}
          </span>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{compNote}</p>

      {parsedInputs.hasInvalid && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          Enter valid non-negative dollar amounts (e.g. 25.00). Invalid fields are treated as $0.00.
        </p>
      )}

      {/* Value Inputs */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label htmlFor="ev-raw" className="mb-1 block text-xs text-muted-foreground">
            Raw ($)
          </label>
          <input
            id="ev-raw"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs tabular-nums text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="ev-psa9" className="text-xs text-muted-foreground">
              PSA 9 ($)
            </label>
            <a
              href={psa9Url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Check PSA 9 eBay Sold Comps"
              className="text-amber-700 hover:underline dark:text-amber-300"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <input
            id="ev-psa9"
            value={psa9Input}
            onChange={(e) => setPsa9Input(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs tabular-nums text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="ev-psa10" className="text-xs text-muted-foreground">
              PSA 10 ($)
            </label>
            <a
              href={psa10Url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Check PSA 10 eBay Sold Comps"
              className="text-amber-700 hover:underline dark:text-amber-300"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <input
            id="ev-psa10"
            value={psa10Input}
            onChange={(e) => setPsa10Input(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs tabular-nums text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      {/* Fee Presets & Shipping */}
      <div className="flex flex-wrap gap-1.5">
        {GRADING_FEE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => setFeeInput(centsToInput(preset.feeCents))}
            className="rounded-lg border border-border bg-background px-2 py-1 text-xs text-muted-foreground transition hover:border-amber-400/50 hover:text-foreground"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="ev-fee" className="mb-1 block text-xs text-muted-foreground">
            Grading Fee ($)
          </label>
          <input
            id="ev-fee"
            value={feeInput}
            onChange={(e) => setFeeInput(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs tabular-nums text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div>
          <label htmlFor="ev-shipping" className="mb-1 block text-xs text-muted-foreground">
            Shipping / Ins. ($)
          </label>
          <input
            id="ev-shipping"
            value={shippingInput}
            onChange={(e) => setShippingInput(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs tabular-nums text-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      {/* Gem Rate Slider + Seller Fee Toggle */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="ev-gem-rate" className="text-muted-foreground">
            Estimated PSA 10 Gem Rate:{" "}
            <strong className="tabular-nums text-foreground">{gemRate}%</strong>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={sellerFeePct === 13}
              onChange={(e) => setSellerFeePct(e.target.checked ? 13 : 0)}
              className="h-3.5 w-3.5 rounded border-input bg-background accent-amber-400"
            />
            Include 13% selling fees
          </label>
        </div>
        <input
          id="ev-gem-rate"
          type="range"
          min={0}
          max={100}
          step={5}
          value={gemRate}
          onChange={(e) => setGemRate(Number(e.target.value))}
          className="w-full accent-amber-400"
        />
      </div>

      {/* Net Outcome Comparison */}
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-background p-2.5 text-center text-xs tabular-nums">
        <div>
          <p className="text-muted-foreground">Keep Raw</p>
          <p className="font-semibold text-foreground">{formatCents(ev.netRawCents)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">PSA 9 Net</p>
          <p className="font-semibold text-foreground">{formatCents(ev.netPsa9Cents)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">PSA 10 Net</p>
          <p className="font-semibold text-amber-700 dark:text-amber-300">
            {formatCents(ev.netPsa10Cents)}
          </p>
        </div>
      </div>
    </div>
  );
}
