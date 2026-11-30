import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { logger } from "@/lib/logger";
import { getEffectiveSetting } from "@/lib/settings";
import { lookupTheCardApiPricing, TheCardApiError } from "@/lib/thecardapi";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    if (!q) {
      return NextResponse.json({ error: "Query parameter 'q' is required" }, { status: 400 });
    }

    const db = getDb();
    const { value: apiKey } = getEffectiveSetting(db, "thecardapi_api_key", userId);
    const customUrl = getEffectiveSetting(db, "custom_pricing_api_url", userId).value.trim();
    if (!apiKey && !customUrl) {
      return NextResponse.json(
        {
          error:
            "Neither TheCardAPI key nor a Custom Pricing API URL is configured. Configure one in Settings.",
          code: "MISSING_API_KEY",
        },
        { status: 400 }
      );
    }

    const platformSetting = getEffectiveSetting(db, "thecardapi_platform").value;
    const platform =
      platformSetting === "ebay" || platformSetting === "tcgplayer" ? platformSetting : "all";

    const result = await lookupTheCardApiPricing({
      apiKey,
      query: q,
      platform,
      limit: 15,
      endpointUrl: customUrl || undefined,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TheCardApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status >= 400 && error.status < 500 ? error.status : 502 }
      );
    }
    logger.error("api/pricing/thecardapi", "GET failed", error);
    return NextResponse.json({ error: "Failed to fetch pricing from TheCardAPI" }, { status: 500 });
  }
}
