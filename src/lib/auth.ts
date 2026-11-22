import crypto from "node:crypto";

export const WAXLY_AUTH_COOKIE = "waxly_token";

function parseCookieToken(cookieHeader: string | null): string {
  if (!cookieHeader) return "";
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.split("=");
    if (rawKey?.trim() === WAXLY_AUTH_COOKIE) {
      return decodeURIComponent(rest.join("=").trim());
    }
  }
  return "";
}

export function isTokenMatch(candidate: string, expectedToken: string): boolean {
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expectedToken, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Timing-safe token check for optional `WAXLY_ACCESS_TOKEN` API protection.
 * Supports `Authorization: Bearer`, `x-waxly-token` header, or `waxly_token` cookie.
 * When `expectedToken` is unset/empty, all requests are permitted (local-first mode).
 */
export function isAuthorizedApiRequest(
  headers: Pick<Headers, "get">,
  expectedToken: string | undefined = process.env.WAXLY_ACCESS_TOKEN
): boolean {
  const token = expectedToken?.trim();
  if (!token) return true;

  const authHeader = headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const custom = headers.get("x-waxly-token")?.trim() ?? "";
  const cookieToken = parseCookieToken(headers.get("cookie"));
  const candidate = bearer || custom || cookieToken;
  if (!candidate) return false;

  return isTokenMatch(candidate, token);
}
