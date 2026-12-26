import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { fetchWithTimeout, readJsonSafe } from "@/lib/http";
import { logger } from "@/lib/logger";
import { getConfiguredSearxngUrl } from "@/lib/webSearch";
import { testApiKeySchema } from "@/lib/validation";

export const POST = withAuth(async (request, userId) => {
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
    const rawUrl = parsed.data.url?.trim() || getConfiguredSearxngUrl(db, userId);
    if (!rawUrl) {
      return NextResponse.json(
        { ok: false, error: "No SearXNG URL provided or saved." },
        { status: 400 }
      );
    }

    let endpoint: string;
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        throw new Error("Invalid protocol");
      }
      const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
      if (
        host === "0.0.0.0" ||
        host === "metadata.google.internal" ||
        host === "169.254.169.254" ||
        host.startsWith("169.254.") ||
        host.startsWith("fe80:")
      ) {
        return NextResponse.json(
          { ok: false, error: "Blocked SearXNG URL host." },
          { status: 400 }
        );
      }
      endpoint = `${u.origin}${u.pathname.replace(/\/+$/, "")}/search?q=pokemon+card&format=json&categories=images`;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Enter a valid http(s) SearXNG URL." },
        { status: 400 }
      );
    }

    const res = await fetchWithTimeout(endpoint, {
      timeoutMs: 6_000,
      redirect: "error",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `SearXNG returned HTTP ${res.status}. Ensure format=json is enabled.` },
        { status: 502 }
      );
    }

    const data = await readJsonSafe<{
      results?: unknown[];
      unresponsive_engines?: Array<[string, string]>;
    }>(res);
    if (!data || !Array.isArray(data.results)) {
      return NextResponse.json(
        { ok: false, error: "SearXNG response did not include a results array." },
        { status: 502 }
      );
    }

    const unresponsive = Array.isArray(data.unresponsive_engines)
      ? data.unresponsive_engines
          .filter((entry): entry is [string, string] => Array.isArray(entry) && entry.length >= 2)
          .map(([engine, reason]) => `${engine} (${reason})`)
      : [];
    const engineNote =
      unresponsive.length > 0 ? ` Unresponsive: ${unresponsive.join(", ")}.` : "";

    return NextResponse.json({
      ok: true,
      message: `Connected to SearXNG (${data.results.length} image results).${engineNote}`,
    });
  } catch (err) {
    logger.error("api/settings/test", "SearXNG connection test failed", err);
    return NextResponse.json(
      { ok: false, error: "Failed to reach SearXNG. Check the URL and network access." },
      { status: 502 }
    );
  }
}, "api/settings/test");
