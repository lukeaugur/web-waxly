import { NextResponse } from "next/server";
import { withAuth } from "@/lib/authContext";
import { lookupSlabCert } from "@/lib/certLookup";

export const GET = withAuth(async (request) => {
  const { searchParams } = new URL(request.url);
  const cert = searchParams.get("cert")?.trim() || "";
  const company = searchParams.get("company")?.trim() || undefined;

  if (!cert || !/^\d{5,14}$/.test(cert)) {
    return NextResponse.json(
      { error: "Valid numeric cert number is required" },
      { status: 400 }
    );
  }

  const result = await lookupSlabCert({ certNumber: cert, company });
  return NextResponse.json(result);
}, "api/catalog/cert");
