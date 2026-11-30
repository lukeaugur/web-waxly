import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/betterAuth";

export async function getRequestUserId(request?: Request): Promise<string | null> {
  try {
    const reqHeaders = request ? request.headers : await headers();
    const session = await getAuth().api.getSession({ headers: reqHeaders });
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Authentication required" }, { status: 401 });
}
