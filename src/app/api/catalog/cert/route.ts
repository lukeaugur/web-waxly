import { NextResponse } from "next/server";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { lookupSlabCert } from "@/lib/certLookup";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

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
}
