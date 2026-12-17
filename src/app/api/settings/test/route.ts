import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { fetchWithTimeout } from "@/lib/http";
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
      endpoint = `${u.origin}${u.pathname.replace(/\/+$/, "")}/search?q=pokemon&format=json`;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Enter a valid http(s) SearXNG URL." },
        { status: 400 }
      );
    }

    const res = await fetchWithTimeout(endpoint, {
      timeoutMs: 6_000,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `SearXNG returned HTTP ${res.status}. Ensure format=json is enabled.` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { results?: unknown[] };
    if (!Array.isArray(data.results)) {
      return NextResponse.json(
        { ok: false, error: "SearXNG response did not include a results array." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Connected to SearXNG (${data.results.length} sample results).`,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to reach SearXNG." },
      { status: 502 }
    );
  }
}, "api/settings/test");
