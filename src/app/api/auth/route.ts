import { NextResponse } from "next/server";
import { z } from "zod";
import { isAuthorizedApiRequest, isTokenMatch, WAXLY_AUTH_COOKIE } from "@/lib/auth";

const loginSchema = z.object({
  token: z.string().trim().min(1),
});

export async function GET(request: Request) {
  const expected = process.env.WAXLY_ACCESS_TOKEN?.trim() ?? "";
  return NextResponse.json({
    authRequired: expected.length > 0,
    authenticated: isAuthorizedApiRequest(request.headers, expected),
  });
}

export async function POST(request: Request) {
  const expected = process.env.WAXLY_ACCESS_TOKEN?.trim() ?? "";
  if (!expected) {
    return NextResponse.json({ ok: true, authRequired: false });
  }

  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success || !isTokenMatch(parsed.data.token, expected)) {
      return NextResponse.json({ error: "Invalid access token" }, { status: 401 });
    }

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    const res = NextResponse.json({ ok: true });
    res.cookies.set(WAXLY_AUTH_COOKIE, expected, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(WAXLY_AUTH_COOKIE);
  return res;
}
