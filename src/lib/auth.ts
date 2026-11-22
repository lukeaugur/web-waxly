import crypto from "node:crypto";

/**
 * Timing-safe token check for optional `WAXLY_ACCESS_TOKEN` API protection.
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
  const candidate = bearer || custom;
  if (!candidate) return false;

  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(token, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
