import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { JustTcgError, lookupJustTcgPrice } from "@/lib/justtcg";
import { logger } from "@/lib/logger";
import { getEffectiveSetting } from "@/lib/settings";
import { lookupTheCardApiPricing, TheCardApiError } from "@/lib/thecardapi";
import { testTradingCardApiConnection, TradingCardApiError } from "@/lib/tradingcardapi";
import { testApiKeySchema } from "@/lib/validation";

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const parsed = testApiKeySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid test request", details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const db = getDb();
    const { provider } = parsed.data;

    if (provider === "justtcg") {
      const apiKey =
        parsed.data.apiKey?.trim() || getEffectiveSetting(db, "justtcg_api_key").value;
      if (!apiKey) {
        return NextResponse.json(
          { ok: false, error: "No JustTCG API key provided or saved." },
          { status: 400 }
        );
      }

      await lookupJustTcgPrice({ apiKey, name: "Lightning Bolt" });
      return NextResponse.json({
        ok: true,
        message: "Connected to JustTCG successfully.",
      });
    }

    if (provider === "tradingcardapi") {
      const apiKey =
        parsed.data.apiKey?.trim() ||
        getEffectiveSetting(db, "tradingcardapi_api_key").value;
      if (!apiKey) {
        return NextResponse.json(
          { ok: false, error: "No Trading Card API key provided or saved." },
          { status: 400 }
        );
      }

      await testTradingCardApiConnection(apiKey);
      return NextResponse.json({
        ok: true,
        message: "Connected to Trading Card API successfully.",
      });
    }

    const apiKey =
      parsed.data.apiKey?.trim() || getEffectiveSetting(db, "thecardapi_api_key").value;
    const customUrl =
      parsed.data.customUrl?.trim() ||
      getEffectiveSetting(db, "custom_pricing_api_url").value.trim();

    if (!apiKey && !customUrl) {
      return NextResponse.json(
        { ok: false, error: "No TheCardAPI key or Custom Pricing URL provided or saved." },
        { status: 400 }
      );
    }

    const result = await lookupTheCardApiPricing({
      apiKey,
      query: "Shohei Ohtani",
      limit: 1,
      endpointUrl: customUrl || undefined,
    });

    return NextResponse.json({
      ok: true,
      message: customUrl
        ? "Connected to Custom Pricing API successfully."
        : "Connected to TheCardAPI successfully.",
      rateLimitRemaining: result.rateLimitRemaining,
    });
  } catch (error) {
    if (
      error instanceof TheCardApiError ||
      error instanceof JustTcgError ||
      error instanceof TradingCardApiError
    ) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status >= 400 && error.status < 500 ? error.status : 502 }
      );
    }
    logger.error("api/settings/test", "POST failed", error);
    return NextResponse.json(
      { ok: false, error: "Failed to reach provider API." },
      { status: 502 }
    );
  }
}
