import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedApiRequest } from "@/lib/auth";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/api/") || pathname === "/api/health" || pathname === "/api/auth") {
    return NextResponse.next();
  }

  if (!isAuthorizedApiRequest(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
