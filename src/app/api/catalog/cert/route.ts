import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { lookupSlabCert } from "@/lib/certLookup";
import { getEffectiveSetting } from "@/lib/settings";

export const GET = withAuth(async (request, userId) => {
  const { searchParams } = new URL(request.url);
  const cert = searchParams.get("cert")?.trim() || "";
  const company = searchParams.get("company")?.trim() || undefined;

  if (!cert || !/^\d{5,14}$/.test(cert)) {
    return NextResponse.json(
      { error: "Valid numeric cert number is required" },
      { status: 400 }
    );
  }

  const db = getDb();
  const gemrateApiKey = getEffectiveSetting(db, "gemrate_api_key", userId).value;
  const result = await lookupSlabCert({ certNumber: cert, company, gemrateApiKey });
  return NextResponse.json(result);
}, "api/catalog/cert");
